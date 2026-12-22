import { db, type SessionRow } from './db'
import { markPlanDone } from './days'
import { endgameById } from '../data/endgames'
import { LADDER } from '../data/themes'
import { openingById } from '../data/openings'
import { nextEndgame } from './endgames-store'
import { loadRepertoire, nextNewLine } from './openings-store'
import { buildPlan, type Plan } from './plan'
import { ladderStage, themeStats } from './puzzles'
import { currentRating } from './rating'
import { getSettings } from './settings'
import { dueCards } from './srs'
import { dayKey, dayStart } from './time'
import { analysedGames, enoughData, findWeaknesses } from './weakness'

export async function makePlan(round = 0, now = Date.now()): Promise<Plan> {
  const [s, attempts, games, rep, due, results] = await Promise.all([getSettings(), db.attempts.toArray(), db.games.toArray(), loadRepertoire(), dueCards(undefined, now), db.endgameResults.toArray()])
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
    due: { puzzle: count('puzzle'), opening: count('opening'), mistake: count('mistake'), endgame: due.filter((c) => c.kind === 'endgame' && endgameById(c.endgameId!.split(':')[0]!)).map((c) => c.endgameId!) },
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
export async function finishBlock(day: string, id: string, now = Date.now()): Promise<void> {
  await db.sessions.where('day').equals(day).modify((r) => {
    if (!r.done.includes(id)) r.done.push(id)
  })
  const s = (await db.sessions.get(day)) as Session | undefined
  if (s && isComplete(s)) await markPlanDone(now)
}
/** Merkt sich erledigte Aufgaben im laufenden Block, damit nach dem Neuladen nichts von vorn beginnt. */
export async function bumpProgress(day: string, id: string): Promise<void> {
  await db.sessions.where('day').equals(day).modify((r) => {
    const p = r.plan as Plan
    p.progress[id] = (p.progress[id] ?? 0) + 1
  })
}
