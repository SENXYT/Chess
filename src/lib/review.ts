import { themeOf, type Theme } from '../data/themes'
import type { Move } from './chess'
import type { GameReport, GameRow } from './db'
import { isErrorClass } from './eval'

/** Ein wichtiger Moment beim Durchgehen der Partie. `ply` = Index des Zuges, um den es geht. */
export interface Stop { kind: 'eroeffnung' | 'fehler' | 'glanz' | 'gegner' | 'knapp'; ply: number }

const MAX_ERRORS = 8
/** So viele wichtige Momente soll es geben, wenn die Partie sie hergibt */
const WANTED = 6

/**
 * Welche Stellen lohnen sich? Eigene Fehler, eigene Glanzzüge, Fehler des Gegners und die Stelle, an der man die Theorie verlässt.
 * Sind das wenige, kommen die Züge dazu, die am meisten gekostet haben, auch wenn sie nur ungenau waren.
 */
export function reviewStops(g: Pick<GameRow, 'myColor' | 'evals'> & { report: GameReport }, moves: Move[], leftTheoryAt = g.report.leftBookAt): Stop[] {
  const r = g.report
  const stops = new Map<number, Stop>()
  const add = (kind: Stop['kind'], plies: number[]) => plies.forEach((ply) => { if (!stops.has(ply)) stops.set(ply, { kind, ply }) })
  const costly = (plies: number[]) => plies.sort((a, b) => r.losses[b]! - r.losses[a]!)
  const all = moves.map((_, i) => i)
  const mine = all.filter((i) => moves[i]!.color === g.myColor), theirs = all.filter((i) => moves[i]!.color !== g.myColor)
  add('fehler', costly(r.moments.map((m) => m.ply).filter((p) => g.evals[p]?.best)).slice(0, MAX_ERRORS))
  add('glanz', mine.filter((i) => r.classes[i] === 'brilliant' || r.classes[i] === 'great'))
  add('gegner', costly(theirs.filter((i) => isErrorClass(r.classes[i]))).slice(0, MAX_ERRORS))
  if (leftTheoryAt !== null) add('eroeffnung', [leftTheoryAt])
  const rest = costly(all.filter((i) => !stops.has(i) && r.classes[i] !== 'book' && r.losses[i]! >= 3))
  add('knapp', rest.slice(0, Math.max(0, WANTED - stops.size)))
  return [...stops.values()].sort((a, b) => a.ply - b.ply)
}

export interface Lesson { theme: Theme; times: number }
/** Was nimmt man mit? Das häufigste Motiv der eigenen Fehler, bei Gleichstand das des teuersten. null = kein klares Motiv. */
export function lessonOf(r: GameReport): Lesson | null {
  const count = new Map<string, number>()
  for (const m of [...r.moments].sort((a, b) => r.losses[b.ply]! - r.losses[a.ply]!))
    for (const k of new Set(m.motifs)) if (themeOf(k)) count.set(k, (count.get(k) ?? 0) + 1)
  const best = [...count].reduce<[string, number] | null>((a, b) => (!a || b[1] > a[1] ? b : a), null)
  return best && { theme: themeOf(best[0])!, times: best[1] }
}
