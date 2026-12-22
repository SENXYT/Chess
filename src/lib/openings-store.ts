import { useLiveQuery } from 'dexie-react-hooks'
import { OPENINGS, type OpeningDef } from '../data/openings'
import { db, type LineState, type OpeningState, type SrsCard, type UserLine } from './db'
import { cardId, drillItems, isOpeningUnlocked, openingLines, progress, type DrillItem, type Line, type LineProgress } from './repertoire'
import type { Settings } from './settings'
import { dueCards, ensureCard, isSolid, type Answer } from './srs'

export interface Repertoire {
  openings: { def: OpeningDef; unlocked: boolean; lines: LineProgress[] }[]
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
  const openings = OPENINGS.map((def) => ({ def, unlocked: isOpeningUnlocked(def, os), lines: progress(openingLines(def, user), st, cm, isSolid) }))
  return { openings, byId: new Map(openings.map((o) => [o.def.id, o.lines])), cards: cm, userLines: user }
}
export const useRepertoire = () => useLiveQuery(loadRepertoire, [])

/** Alle gelernten Stellungen, die heute fällig sind – nach Eröffnung und Zugnummer geordnet. */
export async function dueOpeningItems(openingId?: string, now = Date.now()): Promise<DrillItem[]> {
  const rep = await loadRepertoire()
  const items = drillItems(rep.openings.filter((o) => !openingId || o.def.id === openingId).flatMap((o) => o.lines.map((l) => l.line)), nameOf)
  const due = await dueCards(['opening'], now)
  return due.map((c) => items.get(c.id)).filter((x): x is DrillItem => !!x).sort((a, b) => a.openingId.localeCompare(b.openingId) || a.before.length - b.before.length)
}

/** Alle Stellungen der bereits gelernten Varianten (zum freien Abfragen). */
export function learnedItems(lines: LineProgress[]): DrillItem[] {
  return [...drillItems(lines.filter((l) => l.state === 'gelernt' || l.state === 'sicher').map((l) => l.line), nameOf).values()]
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

/** Welche Variante ist als Nächstes neu dran? Start-Eröffnungen zuerst, reihum die am wenigsten gelernte. */
const STYLE_ORDER: Record<Settings['style'], string[]> = {
  ruhig: ['london', 'caro-kann', 'damengambit_abgelehnt', 'schottisch'],
  angriff: ['schottisch', 'caro-kann', 'london', 'damengambit_abgelehnt'],
  gemischt: ['schottisch', 'caro-kann', 'london', 'damengambit_abgelehnt'],
}
export function nextNewLine(rep: Repertoire, style: Settings['style'] = 'gemischt'): LineProgress | undefined {
  const rank = (id: string) => (STYLE_ORDER[style].indexOf(id) + 10) % 10 // unbekannte (−1) ans Ende
  const open = rep.openings.filter((o) => o.unlocked && o.def.group !== 'bekannt')
  const learned = (l: LineProgress[]) => l.filter((x) => x.state === 'gelernt' || x.state === 'sicher').length
  const sorted = [...open].sort((a, b) => learned(a.lines) - learned(b.lines) || rank(a.def.id) - rank(b.def.id))
  for (const o of sorted) {
    const n = o.lines.find((l) => l.state === 'neu')
    if (n) return n
  }
  const known = rep.openings.filter((o) => o.def.group === 'bekannt').flatMap((o) => o.lines)
  return known.find((l) => l.state === 'neu')
}
