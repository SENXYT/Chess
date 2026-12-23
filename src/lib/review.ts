import { themeOf, type Theme } from '../data/themes'
import type { Move } from './chess'
import type { GameReport, GameRow } from './db'

/** Eine Station beim Durchgehen der Partie. `ply` = Index des Zuges, um den es geht. */
export type Stop =
  | { kind: 'start' }
  | { kind: 'eroeffnung' | 'fehler' | 'glanz' | 'genutzt'; ply: number }
  | { kind: 'ende' }

const MAX_ERRORS = 5
const byLoss = (r: GameReport) => (a: number, b: number) => r.losses[b]! - r.losses[a]!

/** Welche Stellen lohnen sich? Die teuersten eigenen Fehler, ein besonders guter Zug und ausgenutzte Patzer des Gegners. */
export function reviewStops(g: Pick<GameRow, 'myColor' | 'evals'> & { report: GameReport }, moves: Move[]): Stop[] {
  const r = g.report
  const mine = (i: number) => moves[i]?.color === g.myColor
  const errors = r.moments.map((m) => m.ply).filter((p) => g.evals[p]?.best).sort(byLoss(r)).slice(0, MAX_ERRORS)
  const at = (c: string) => r.classes.findIndex((x, i) => x === c && mine(i))
  const top = at('brilliant') >= 0 ? at('brilliant') : at('great')
  const used = moves
    .map((_, i) => i)
    .filter((i) => i > 0 && mine(i) && r.classes[i - 1] === 'blunder' && ['brilliant', 'great', 'best', 'excellent'].includes(r.classes[i]!) && i !== top)
    .sort((a, b) => r.losses[b - 1]! - r.losses[a - 1]!)
    .slice(0, 2)
  const stops: Extract<Stop, { ply: number }>[] = [
    ...errors.map((ply) => ({ kind: 'fehler' as const, ply })),
    ...(top >= 0 ? [{ kind: 'glanz' as const, ply: top }] : []),
    ...used.map((ply) => ({ kind: 'genutzt' as const, ply })),
    ...(r.leftBookAt !== null && !errors.includes(r.leftBookAt) ? [{ kind: 'eroeffnung' as const, ply: r.leftBookAt }] : []),
  ]
  return [{ kind: 'start' }, ...stops.sort((a, b) => a.ply - b.ply), { kind: 'ende' }]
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
