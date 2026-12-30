import { describe, expect, it } from 'vitest'
import { tryMove } from '../src/lib/chess'
import { pickHuman } from '../src/lib/bot'
import type { EngineLine } from '../src/lib/engine'
import { pawnRace } from '../src/lib/quadrat'
import { checkers, promotionThreats, threatMoves } from '../src/lib/facts'

/** Immer gleiche Zufallszahlen */
const dice = () => { let s = 7; return () => (s = (s * 48271) % 2147483647) / 2147483647 }
const line = (move: string, cp: number | null, mate: number | null = null): EngineLine => ({ cp, mate, depth: 12, pv: [move] })
const share = (fen: string, lines: EngineLine[], elo: number, move: string) => {
  const r = dice()
  return Array.from({ length: 2000 }, () => pickHuman(fen, lines, elo, null, r)).filter((m) => m === move).length / 2000
}

describe('Computergegner', () => {
  it('sieht Matt in einem Zug etwa so oft wie Menschen, stärkere Stufen öfter', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3QR1K1 w - - 0 40'
    const lines = [line('e1e8', null, 1), line('d1d8', null, 1), ...['d1d7', 'd1d5', 'd1a4', 'd1b3', 'e1e7', 'g2g3', 'h2h3', 'g1f1', 'e1e3', 'd1c1'].map((m) => line(m, 1400))].filter((l) => l.pv[0] !== 'd1d8')
    expect(tryMove(fen, 'e1e8')!.san).toBe('Re8#')
    const s = [300, 500, 700, 900, 1100].map((e) => share(fen, lines, e, 'e1e8'))
    expect(s[0]).toBeGreaterThan(0.4)
    expect(s[4]).toBeGreaterThan(0.8)
    for (let i = 1; i < s.length; i++) expect(s[i]).toBeGreaterThan(s[i - 1]!)
  })
  it('macht aus dem Bauern eine Dame, keinen Springer', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 w - - 0 60'
    const lines = ['q', 'r', 'b', 'n'].map((p, i) => line(`a7a8${p}`, 900 - i * 50)).concat(line('a1b2', 800))
    for (const p of ['r', 'b', 'n']) expect(share(fen, lines, 300, `a7a8${p}`)).toBe(0)
  })
})

describe('Was droht?', () => {
  it('nennt einen Bauern, der gleich zur Dame wird, aber nicht, wenn man sie schlagen kann', () => {
    expect(promotionThreats('8/4P1pp/7k/8/8/8/8/K7 b - - 0 1', 'b').map((m) => m.san)).toEqual(['e8=Q'])
    expect(promotionThreats('r7/4P1pp/7k/8/8/8/8/K7 b - - 0 1', 'b')).toEqual([])
  })
  it('zeigt im Schach, wer Schach gibt', () => {
    const fen = 'r1b1kbnr/ppN1pppp/2n5/3q4/8/8/PPPP1PPP/R1BQKBNR b KQkq - 0 1'
    expect(threatMoves(fen, 'b')).toEqual([])
    expect(checkers(fen, 'b')).toEqual([{ from: 'c7', to: 'e8' }])
  })
})

describe('Quadratregel', () => {
  it('sagt für jede Übung richtig, ob der König den Bauern einholt', () => {
    expect(pawnRace('8/8/8/7k/P7/8/8/K7 w - - 0 1')!.king).toBe('draussen')
    expect(pawnRace('8/8/8/8/P4k2/8/8/7K b - - 0 1')!.king).toBe('knapp')
    const r = pawnRace('8/8/8/2k5/6P1/8/8/K7 b - - 0 1')!
    expect(r.king).toBe('drin')
    expect(r.squares).toHaveLength(25)
    expect(r.squares).toEqual(expect.arrayContaining(['c4', 'g8', 'c8', 'g4']))
    expect(pawnRace('8/8/8/1k6/6P1/8/8/7K w - - 0 1')!.king).toBe('draussen')
    expect(pawnRace('8/8/8/2k5/6P1/8/8/6RK b - - 0 1')).toBeNull()
  })
})
