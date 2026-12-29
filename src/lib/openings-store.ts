import { useLiveQuery } from 'dexie-react-hooks'
import { OPENINGS, type OpeningDef } from '../data/openings'
import type { Color } from './chess'
import { db, type LineState, type OpeningMode, type OpeningState, type SrsCard, type UserLine } from './db'
import { cardId, drillItems, isKnown, openingLines, openingMode, progress, type DrillItem, type Line, type LineProgress, type Step } from './repertoire'
import type { Settings } from './settings'
import { dueCards, ensureCard, isSolid, type Answer } from './srs'

export interface Repertoire {
  openings: { def: OpeningDef; mode: OpeningMode; lines: LineProgress[] }[]
  byId: Map<string, LineProgress[]>
  cards: Map<string, SrsCard>
  userLines: UserLine[]
}

const nameOf = (id: string) => OPENINGS.find((o) => o.id === id)?.name ?? id

export async function loadRepertoire(): Promise<Repertoire> {
  const [states, open, user, cards] = await Promise.all([db.lineStates.toArray(), db.openingStates.toArray(), db.userLines.toArray(), db.cards.where('kind').equals('opening').toArray()])
  const st = new Map<string, LineState>(states.map((s) => [s.id, s]))
  const os = new Map<string, OpeningState>(open.map((s) => [s.id, s]))
  const cm = new Map(cards.map((c) => [c.id, c]))
  const openings = OPENINGS.map((def) => {
    const lines = openingLines(def, user)
    const mode = openingMode(def, os.get(def.id), lines.some((l) => st.get(l.id)?.learnedAt))
    return { def, mode, lines: progress(lines, st, cm, isSolid, mode === 'kann') }
  })
  return { openings, byId: new Map(openings.map((o) => [o.def.id, o.lines])), cards: cm, userLines: user }
}
export const useRepertoire = () => useLiveQuery(loadRepertoire, [])

/** Alle gelernten Stellungen, die heute fällig sind – nach Eröffnung und Zugnummer geordnet. */
export async function dueOpeningItems(openingId?: string, now = Date.now()): Promise<DrillItem[]> {
  const rep = await loadRepertoire()
  const items = drillItems(rep.openings.filter((o) => (openingId ? o.def.id === openingId : o.mode !== 'aus')).flatMap((o) => o.lines.map((l) => l.line)), nameOf)
  const due = await dueCards(['opening'], now)
  return due.map((c) => items.get(c.id)).filter((x): x is DrillItem => !!x).sort((a, b) => a.openingId.localeCompare(b.openingId) || a.before.length - b.before.length)
}

/** Alle Stellungen der bereits gelernten Varianten (zum freien Abfragen). */
export function learnedItems(lines: LineProgress[]): DrillItem[] {
  return [...drillItems(lines.filter(isKnown).map((l) => l.line), nameOf).values()]
}

/** Nach dem Lernen: Variante als gelernt merken und für jede eigene Stellung eine Karte anlegen. */
export async function finishLine(line: Line, missed: Set<string>, now = Date.now()): Promise<void> {
  for (const s of line.steps) {
    if (!s.mine) continue
    const id = cardId(line.color, s.key, s.san)
    const answer: Answer = missed.has(id) ? 'again' : 'good'
    await ensureCard(id, 'opening', { opening: { color: line.color, openingId: line.openingId, key: s.key, san: s.san } }, answer, now)
  }
  const old = await db.lineStates.get(line.id)
  await db.lineStates.put({ id: line.id, unlocked: true, learnedAt: old?.learnedAt ?? now })
}

/** Theoriezug aus einer Partie geübt: Gehört er zu einer Eröffnung, die man lernt oder kann, fragt ihn die App später wieder ab. */
export async function rememberTheory(color: Color, step: Pick<Step, 'key' | 'san'>, missed: boolean, now = Date.now()): Promise<boolean> {
  const rep = await loadRepertoire()
  const id = cardId(color, step.key, step.san)
  const it = drillItems(rep.openings.filter((o) => o.mode !== 'aus').flatMap((o) => o.lines.map((l) => l.line)), nameOf).get(id)
  if (!it) return false
  await ensureCard(id, 'opening', { opening: { color, openingId: it.openingId, key: step.key, san: step.san } }, missed ? 'again' : 'good', now)
  return true
}

export async function setOpeningMode(id: string, mode: OpeningMode, now = Date.now()): Promise<void> {
  await db.openingStates.put({ id, unlocked: mode !== 'aus', mode, at: now })
}

/** „Kann ich schon“ für eine einzelne Variante. Es entstehen keine Übungen, die nächste Variante wird frei. */
export async function markLineKnown(id: string, known: boolean, now = Date.now()): Promise<void> {
  const old = await db.lineStates.get(id)
  await db.lineStates.put({ id, unlocked: true, ...(old?.learnedAt ? { learnedAt: old.learnedAt } : {}), ...(known ? { knownAt: now } : {}) })
}

/** Fängt Eröffnungen ganz von vorn an: Lernstand und Abfragen weg, eigene Varianten bleiben. */
export async function resetOpenings(ids: string[]): Promise<void> {
  await db.transaction('rw', [db.lineStates, db.openingStates, db.userLines, db.cards], async () => {
    const rep = await loadRepertoire()
    const [mine, rest] = [rep.openings.filter((o) => ids.includes(o.def.id)), rep.openings.filter((o) => !ids.includes(o.def.id))]
    // Stellungen, die eine andere gelernte Eröffnung auch braucht (z. B. der erste Zug), behalten ihre Abfrage.
    const keep = new Set(rest.flatMap((o) => learnedItems(o.lines)).map((x) => x.id))
    const cards = [...drillItems(mine.flatMap((o) => o.lines.map((l) => l.line)), nameOf).keys()].filter((id) => !keep.has(id))
    await db.cards.bulkDelete(cards)
    await db.lineStates.bulkDelete(mine.flatMap((o) => o.lines.map((l) => l.line.id)))
    for (const o of mine) if (o.mode !== 'aus') await setOpeningMode(o.def.id, 'lernen')
  })
}

/** Welche Variante ist als Nächstes neu dran? Nur aus Eröffnungen, die der Nutzer lernen will, reihum die am wenigsten gelernte. */
const STYLE_ORDER: Record<Settings['style'], string[]> = {
  ruhig: ['london', 'caro-kann', 'damengambit_abgelehnt', 'schottisch'],
  angriff: ['schottisch', 'caro-kann', 'london', 'damengambit_abgelehnt'],
  gemischt: ['schottisch', 'caro-kann', 'london', 'damengambit_abgelehnt'],
}
export function nextNewLine(rep: Repertoire, style: Settings['style'] = 'gemischt'): LineProgress | undefined {
  const rank = (id: string) => (STYLE_ORDER[style].indexOf(id) + 10) % 10 // unbekannte (−1) ans Ende
  const open = rep.openings.filter((o) => o.mode === 'lernen')
  const learned = (l: LineProgress[]) => l.filter(isKnown).length
  const sorted = [...open].sort((a, b) => learned(a.lines) - learned(b.lines) || rank(a.def.id) - rank(b.def.id))
  for (const o of sorted) {
    const n = o.lines.find((l) => l.state === 'neu')
    if (n) return n
  }
  return undefined
}
