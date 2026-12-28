import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { playMoves, START_FEN } from '../src/lib/chess'
import type { GameReport, GameRow, PlyEval } from '../src/lib/db'
import { lessonOf, reviewStops } from '../src/lib/review'
import { merge } from '../src/lib/sync'

const ev = (cp: number | null, best: string | null = null, mate: number | null = null): PlyEval => ({ cp, mate, best, pv: best ? [best] : [], alts: [] })
const game = (myColor: 'w' | 'b') => {
  const moves = playMoves(START_FEN, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
  const evals = [ev(20, 'e2e4'), ev(20, 'e7e5'), ev(20, 'g1f3'), ev(10, 'g8f6'), ev(10, 'g1f3'), ev(-20, 'g7g6'), ev(null, 'h5f7', 1), ev(10_000)]
  const row = { id: 'x', myColor, result: '1-0', evals, moves: moves.map((m) => m.san), white: 'A', black: 'B' } as unknown as GameRow
  return { g: { ...row, report: buildReport(row, moves, evals, [], () => false) }, moves }
}

describe('Partie mit dem Coach durchgehen', () => {
  it('hält beim eigenen Patzer an und nennt das Motiv dazu', () => {
    const { g, moves } = game('b')
    expect(reviewStops(g, moves)).toEqual([{ kind: 'fehler', ply: 5 }])
    expect(lessonOf(g.report)).toMatchObject({ theme: { key: 'mateIn1' }, times: 1 })
  })
  it('hält beim Patzer des Gegners an, auch wenn man selbst nichts falsch gemacht hat', () => {
    const { g, moves } = game('w')
    const stops = reviewStops(g, moves)
    expect(stops.some((s) => s.kind === 'fehler')).toBe(false)
    expect(stops).toContainEqual({ kind: 'gegner', ply: 5 })
  })
  it('füllt eine ruhige Partie mit den teuersten Zügen auf, erfindet aber keine Momente', () => {
    const moves = playMoves(START_FEN, ['e4', 'e5', 'Nf3', 'Nc6', 'a3', 'a6', 'h3', 'h6', 'Nc3', 'Nf6'])
    const report = (losses: number[]) => ({ classes: losses.map(() => 'good'), losses, moments: [], leftBookAt: null }) as unknown as GameReport
    const at = (losses: number[]) => reviewStops({ myColor: 'w', evals: [], report: report(losses) }, moves).map((s) => s.ply)
    expect(at([0, 0, 0, 0, 4, 5, 6, 3, 7, 8])).toEqual([4, 5, 6, 7, 8, 9])
    expect(at([4, 4, 4, 4, 4, 5, 6, 3, 7, 8])).toHaveLength(6)
    expect(at([0, 0, 0, 0, 1, 1, 0, 2, 0, 0])).toEqual([])
  })
  it('merkt sich auf zwei Geräten, dass die Partie besprochen ist', () => {
    const a = { id: 'x', state: 'done', myColor: 'w', report: { v: 2 }, reviewedAt: 5 }, b = { id: 'x', state: 'done', myColor: 'w', report: { v: 2 } }
    expect(merge('games', b, a, true).reviewedAt).toBe(5)
  })
})
