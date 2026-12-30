import { gameAccuracy } from './analysis'
import type { GameRow, RatingPoint } from './db'
import { mean } from './eval'
import { dayKey } from './time'
import { MIN_GAMES } from './weakness'

export function deviation(xs: number[]): number {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}

export interface Span { games: number; blunders: number; accuracy: number; spread: number }
export interface Consistency { now: Span; before: Span | null }
const WINDOW = 10
/** Beständigkeit: Patzer je Partie und Schwankung der Genauigkeit, letzte 10 Partien gegen die 10 davor. */
export function consistency(games: GameRow[]): Consistency | null {
  const done = analysedByDate(games)
  if (done.length < MIN_GAMES) return null
  const span = (g: GameRow[]): Span => {
    const acc = g.map(accuracyShown)
    return { games: g.length, blunders: mean(g.map((x) => x.report!.blunders)), accuracy: mean(acc), spread: deviation(acc) }
  }
  const before = done.slice(-2 * WINDOW, -WINDOW)
  return { now: span(done.slice(-WINDOW)), before: before.length >= MIN_GAMES ? span(before) : null }
}
/** eigene Genauigkeit einer ausgewerteten Partie */
export const accuracyShown = (g: GameRow) => gameAccuracy({ ...g, report: g.report! }).mine
export const analysedByDate = (games: GameRow[]) => games.filter((g) => g.state === 'done' && g.report).sort((a, b) => a.at - b.at)

/** Ein Wertungspunkt je Trainingstag (der letzte). */
export function ratingByDay(points: RatingPoint[]): { day: string; rating: number }[] {
  const m = new Map<string, number>()
  for (const p of points) m.set(dayKey(p.at), p.rating)
  return [...m].map(([day, rating]) => ({ day, rating }))
}

export interface OpeningScore { name: string; win: number; draw: number; loss: number; total: number }
export function byOpening(games: GameRow[], nameOf: (id: string) => string | undefined): OpeningScore[] {
  const m = new Map<string, OpeningScore>()
  for (const g of games) {
    if (g.result === '*') continue
    const base = (g.report?.openingId && nameOf(g.report.openingId)) || g.openingName?.split(':')[0]
    if (!base) continue
    const name = `${base} (${g.myColor === 'w' ? 'Weiß' : 'Schwarz'})`
    const r = m.get(name) ?? { name, win: 0, draw: 0, loss: 0, total: 0 }
    r.total++
    if (g.result === '1/2-1/2') r.draw++
    else if ((g.result === '1-0') === (g.myColor === 'w')) r.win++
    else r.loss++
    m.set(name, r)
  }
  return [...m.values()].sort((a, b) => b.total - a.total)
}
