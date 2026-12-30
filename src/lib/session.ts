import { db, type SessionRow } from './db'
import { markPlanDone } from './days'
import { endgameById } from '../data/endgames'
import { LADDER } from '../data/themes'
import { openingById } from '../data/openings'
import { nextEndgame } from './endgames-store'
import { dueOpeningItems, loadRepertoire, nextNewLine } from './openings-store'
import { buildPlan, type Plan } from './plan'
import { ladderStage, themeStats } from './puzzles'
import { currentRating } from './rating'
import { getSettings } from './settings'
import { dueCards } from './srs'
import { dayKey, dayStart } from './time'
import { analysedGames, enoughData, findWeaknesses } from './weakness'

export async function makePlan(round = 0, now = Date.now()): Promise<Plan> {
  const [dueOpenings, s, attempts, games, rep, due, results] = await Promise.all([dueOpeningItems(undefined, now), getSettings(), db.attempts.toArray(), db.games.toArray(), loadRepertoire(), dueCards(undefined, now), db.endgameResults.toArray()])
  const { rating } = await currentRating(s.startRating)
  const count = (k: string) => due.filter((c) => c.kind === k).length
  const stats = themeStats(attempts)
  const stage = ladderStage(stats)
  const line = nextNewLine(rep, s.style)?.line
  const eg = nextEndgame(results)
  const last = analysedGames(games)
  const st = LADDER[stage] ? stats.get(LADDER[stage]!.key)! : { hits: 0, tries: 0 }
  return buildPlan({
    minutes: s.minutes,
    dayIndex: Math.round(dayStart(now) / 86_400_000),
    round,
    due: { puzzle: count('puzzle'), opening: dueOpenings.length, mistake: count('mistake'), endgame: due.filter((c) => c.kind === 'endgame' && endgameById(c.endgameId!.split(':')[0]!)).map((c) => c.endgameId!) },
    weaknesses: enoughData(attempts, games) ? findWeaknesses(attempts, games, rating) : [],
    stage,
    stageStat: st,
    newLine: line ? { openingId: line.openingId, openingName: openingById(line.openingId)!.name, lineId: line.id, lineName: line.name, isFirst: rep.byId.get(line.openingId)!.every((l) => l.state === 'neu' || l.state === 'gesperrt') } : null,
    endgame: eg ? { id: `${eg.def.id}:${eg.index}`, name: eg.def.name } : null,
    games: { analysed: last.length, blunders: last.reduce((n, g) => n + g.report!.blunders, 0) },
  })
}

export type Session = Omit<SessionRow, 'plan'> & { plan: Plan }
export async function loadSession(now = Date.now()): Promise<Session | null> {
  return ((await db.sessions.get(dayKey(now))) as Session | undefined) ?? null
}
export const isComplete = (s: Session) => s.plan.blocks.every((b) => s.done.includes(b.id))

/** Setzt die heutige Einheit fort oder beginnt sie. Ist sie fertig, startet eine weitere Runde. */
export async function startSession(now = Date.now()): Promise<Session> {
  const old = await loadSession(now)
  if (old && !isComplete(old)) return old
  const row: Session = { day: dayKey(now), plan: await makePlan(old ? old.plan.round + 1 : 0, now), done: [], createdAt: now }
  await db.sessions.put(row)
  return row
}
/** Nach einer neuen Auswahl der Eröffnungen: Der Block „Neue Züge“ im laufenden Training zieht mit. */
export async function refreshOpeningBlock(now = Date.now()): Promise<void> {
  const row = await loadSession(now)
  const at = row?.plan.blocks.findIndex((b) => b.kind === 'opening-new' && !row.done.includes(b.id)) ?? -1
  if (!row || at < 0) return
  const rep = await loadRepertoire()
  const b = row.plan.blocks[at]!
  const o = rep.openings.find((x) => x.def.id === b.openingId)
  if (o?.mode === 'lernen' && o.lines.some((l) => l.line.id === b.lineId && l.state === 'neu')) return
  const block = (await makePlan(row.plan.round, now)).blocks.find((x) => x.kind === 'opening-new')
  const blocks = row.plan.blocks.flatMap((x, i) => (i !== at ? [x] : block ? [{ ...block, id: b.id }] : []))
  await db.sessions.update(row.day, { plan: { ...row.plan, blocks } })
  if (isComplete({ ...row, plan: { ...row.plan, blocks } })) await markPlanDone(row.day)
}
/** Ausgelassen: Der Block ist weg, zählt aber nicht als geübt. Steht in `done`, weil diese Liste zwischen Geräten zusammengelegt wird. */
const SKIP = 'aus:'
export const isSkipped = (s: Pick<Session, 'done'>, id: string) => s.done.includes(SKIP + id)
export async function finishBlock(day: string, id: string, skipped = false): Promise<void> {
  await db.sessions.where('day').equals(day).modify((r) => {
    if (r.done.includes(id)) return
    r.done.push(id, ...(skipped ? [SKIP + id] : []))
  })
  const s = (await db.sessions.get(day)) as Session | undefined
  if (s && isComplete(s) && !s.plan.blocks.every((b) => isSkipped(s, b.id))) await markPlanDone(day)
}
/** Merkt sich erledigte Aufgaben im laufenden Block, damit nach dem Neuladen nichts von vorn beginnt. */
export async function bumpProgress(day: string, id: string): Promise<void> {
  await db.sessions.where('day').equals(day).modify((r) => {
    const p = r.plan as Plan
    p.progress[id] = (p.progress[id] ?? 0) + 1
  })
}
