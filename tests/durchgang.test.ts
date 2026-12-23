import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { playMoves, START_FEN } from '../src/lib/chess'
import type { GameRow, PlyEval } from '../src/lib/db'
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
    expect(reviewStops(g, moves)).toEqual([{ kind: 'start' }, { kind: 'fehler', ply: 5 }, { kind: 'ende' }])
    expect(lessonOf(g.report)).toMatchObject({ theme: { key: 'mateIn1' }, times: 1 })
  })
  it('lobt den Gewinner, der den Patzer des Gegners nutzt', () => {
    const { g, moves } = game('w')
    const stops = reviewStops(g, moves)
    expect(stops.some((s) => s.kind === 'fehler')).toBe(false)
    expect(stops.some((s) => (s.kind === 'genutzt' || s.kind === 'glanz') && s.ply === 6)).toBe(true)
  })
  it('merkt sich auf zwei Geräten, dass die Partie besprochen ist', () => {
    const a = { id: 'x', state: 'done', myColor: 'w', report: { v: 2 }, reviewedAt: 5 }, b = { id: 'x', state: 'done', myColor: 'w', report: { v: 2 } }
    expect(merge('games', b, a, true).reviewedAt).toBe(5)
  })
})
