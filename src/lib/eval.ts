import type { Color } from './chess'
import type { MoveClass, PlyEval } from './db'

export interface Score { cp: number | null; mate: number | null }

/** Gewinnwahrscheinlichkeit 0–100 aus Sicht der bewerteten Seite (Formel von Lichess). */
export function winPercent(s: Score): number {
  if (s.mate !== null) return s.mate > 0 ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1)
}

export const negate = (s: Score): Score => ({
  cp: s.cp === null ? null : s.cp === 0 ? 0 : -s.cp,
  mate: s.mate === null ? null : -s.mate,
})
export const forColor = (whiteView: Score, c: Color): Score => (c === 'w' ? whiteView : negate(whiteView))

/** Einstufung nach verlorener Gewinnwahrscheinlichkeit (in Prozentpunkten). */
export function classify(loss: number, isBest: boolean): Exclude<MoveClass, 'book'> {
  if (isBest || loss < 1) return 'best'
  if (loss < 5) return 'good'
  if (loss < 10) return 'inaccuracy'
  if (loss < 15) return 'mistake'
  return 'blunder'
}

export const CLASS_INFO: Record<MoveClass, { name: string; mark: string; tone: 'good' | 'warn' | 'bad' | 'muted' }> = {
  book: { name: 'Repertoire', mark: '▤', tone: 'muted' },
  best: { name: 'Bester Zug', mark: '★', tone: 'good' },
  good: { name: 'Gut', mark: '✓', tone: 'good' },
  inaccuracy: { name: 'Ungenau', mark: '?!', tone: 'warn' },
  mistake: { name: 'Fehler', mark: '?', tone: 'bad' },
  blunder: { name: 'Patzer', mark: '??', tone: 'bad' },
}

/** Genauigkeit eines einzelnen Zuges in Prozent (Formel von Lichess). */
export function moveAccuracy(loss: number): number {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * Math.max(0, loss)) - 3.1669))
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
export function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1))
}

export function formatScore(s: Score): string {
  if (s.mate !== null) return s.mate === 0 ? 'Matt' : `${s.mate > 0 ? '' : '−'}Matt in ${Math.abs(s.mate)}`
  const v = (s.cp ?? 0) / 100
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`
}

/** Satz statt Zahl; Score aus Sicht von Weiß. */
export function describeScore(s: Score): string {
  if (s.mate !== null) return `${s.mate > 0 ? 'Weiß' : 'Schwarz'} kann Matt erzwingen`
  const w = winPercent(s)
  const side = w >= 50 ? 'Weiß' : 'Schwarz'
  const d = Math.abs(w - 50)
  if (d < 5) return 'Ungefähr ausgeglichen'
  if (d < 15) return `${side} steht etwas besser`
  if (d < 30) return `${side} steht klar besser`
  return `${side} steht auf Gewinn`
}

export const scoreOf = (e: Pick<PlyEval, 'cp' | 'mate'>): Score => ({ cp: e.cp, mate: e.mate })
