import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { playMoves } from '../src/lib/chess'
import { gameComment, standing } from '../src/lib/comment'
import { db, type GameRow, type PlyEval } from '../src/lib/db'
import { classify } from '../src/lib/eval'
import { explainMistake } from '../src/lib/explain'
import { gameElo, levelWin, measuredSlope, ownLevel } from '../src/lib/niveau'
import { specialClass } from '../src/lib/special'

const cp = (x: number) => ({ cp: x, mate: null })
const loss = (a: number, b: number, level: number) => levelWin(cp(a), level) - levelWin(cp(b), level)

describe('Zugarten nach Spielstärke', () => {
  it('derselbe Vorteil zählt auf höherem Niveau mehr', () => {
    expect(measuredSlope(900)).toBeLessThan(measuredSlope(1500))
    expect(measuredSlope(100)).toBe(measuredSlope(800))
    expect(levelWin(cp(0), 500)).toBe(50)
    expect(levelWin(cp(200), 500) + levelWin(cp(-200), 500)).toBeCloseTo(100)
  })
  it('Kleinigkeiten sind am Anfang kein Fehler, eine verschenkte Figur schon', () => {
    expect(classify(loss(100, -30, 500), false)).toBe('inaccuracy')
    expect(classify(loss(100, -30, 2200), false)).toBe('mistake')
    expect(classify(loss(0, -300, 500), false, true)).toBe('blunder')
  })
  // Stellung aus einer Rückmeldung: Springer schlägt g5, der Gegner greift die Dame an. Kein Material weg, nur der Vorteil.
  const fen = '2rqkbr1/1Q1bpp1p/p1n2n2/3p2p1/3P1B2/2PB1N2/PP3PPP/RN3RK1 w - - 0 11'
  const e = (x: number, pv: string[]): PlyEval => ({ ...cp(x), best: pv[0]!, pv, alts: [] })
  it('ohne handfesten Grund ist es unter 1400 nur ungenau, und der Satz sagt schlicht, was sich ändert', () => {
    const moves = playMoves(fen, ['Nxg5'])
    const evals = [e(200, ['f4g3', 'f6h5']), e(-60, ['c6a5', 'b7a6'])]
    const g = { id: 'x', myColor: 'w', startFen: fen, moves: ['Nxg5'], evals } as unknown as GameRow
    const at = (level: number) => buildReport(g, moves, evals, [], undefined, [], level)
    expect(at(500).classes).toEqual(['inaccuracy'])
    expect(at(2000).classes[0]).toBe('blunder')
    expect(at(500).moments).toEqual([])
    expect(gameComment({ ...g, report: at(500) }, moves, 0).why).toEqual(['Vorher standest du etwas besser, jetzt steht es gleich.'])
  })
  it('sagt aus Sicht des Lesers, wie sich die Lage ändert', () => {
    expect(standing(cp(0), cp(-400))).toBe('Vorher stand es gleich, jetzt stehst du klar schlechter.')
    expect(standing(cp(500), cp(320))).toBe('Du stehst danach etwas schlechter als vorher.')
  })
})

describe('Gründe nennen, was wirklich verloren geht', () => {
  it('zählt über mehrere Züge zusammen, statt nur einen Angriff zu melden', () => {
    // Der Turm gibt Schach, danach fällt der Läufer
    const x = explainMistake({ fen: '4r1k1/5ppp/8/8/1b6/8/5PPP/3R2K1 b - - 0 1', played: 'g8f8', bestPv: ['g7g6', 'g1f1'], replyPv: ['d1d4', 'b4a3', 'd4a4', 'a3b2', 'a4a2', 'b2c3'], before: cp(300), after: cp(-20) })
    expect(x.clear).toBe(false) // nichts geht verloren, also auch kein erfundener Grund
    expect(x.text).toEqual([])
    const y = explainMistake({ fen: '6k1/5ppp/8/8/1b6/8/5PPP/3R2K1 b - - 0 1', played: 'h7h6', bestPv: ['g7g6'], replyPv: ['d1d8', 'g8h7', 'd8d4', 'h7g8', 'd4b4'], before: cp(300), after: cp(-500) })
    expect(y.text[0]).toBe('Der Gegner antwortet: Turm nach d8, Schach. Kurz darauf verlierst du einen Läufer.')
    expect(y.clear).toBe(true)
  })
})

describe('Geschätzte Elo einer Partie', () => {
  const usual = Array.from({ length: 30 }, (_, i) => (i % 5 === 0 ? 20 : 1))
  it('liegt bei üblicher Genauigkeit nah an der Wertung und bewegt sich mit der Genauigkeit', () => {
    expect(Math.abs(gameElo(usual, 800)! - 800)).toBeLessThanOrEqual(100)
    expect(gameElo(usual.map(() => 0.2), 800)!).toBeGreaterThan(1000)
    expect(gameElo(usual.map(() => 12), 800)!).toBeLessThan(600)
  })
  it('sagt bei sehr kurzen Partien nichts', () => {
    expect(gameElo([0, 0, 0, 0], 800)).toBeNull()
  })
  it('nimmt die eigene Wertung, sonst die der letzten Partie, sonst die Angabe vom Start', async () => {
    expect(await ownLevel({ myColor: 'w', whiteElo: 640 })).toBe(640)
    expect(await ownLevel({ myColor: 'w', blackElo: 900 })).toBe(500)
    await db.games.put({ id: 'n', at: 5, myColor: 'b', blackElo: 720, state: 'pending' } as GameRow)
    expect(await ownLevel()).toBe(720)
    await db.games.delete('n')
  })
})

it('Brillant darf ein Opfer auch sein, wenn es einen fast gleich guten ruhigen Zug gibt', () => {
  // Echte Partie: Der Springer nimmt auf e5 und darf geschlagen werden, dann fällt der Turm auf c6
  const [move] = playMoves('3q1rk1/p4ppp/1prpn3/4p3/2P5/P2P1NP1/3Q1PBP/R3K2R w KQ - 0 20', ['Nxe5'])
  const before: PlyEval = { ...cp(540), best: 'f3e5', pv: ['f3e5'], alts: [{ move: 'e1g1', ...cp(530) }] }
  expect(specialClass({ move: move!, prev: null, before, after: { ...cp(540), best: 'd6e5', pv: [], alts: [] }, loss: 0, prevLoss: 0 })).toBe('brilliant')
})
