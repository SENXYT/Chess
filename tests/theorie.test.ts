import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { OPENINGS } from '../src/data/openings'
import { playMoves, START_FEN } from '../src/lib/chess'
import { db, type GameReport, type PlyEval } from '../src/lib/db'
import { rememberTheory, setOpeningMode } from '../src/lib/openings-store'
import { openingLines } from '../src/lib/repertoire'
import { makeTheory, theoryLine, theoryOf, theorySlips } from '../src/lib/theorie'

const raw = JSON.parse(readFileSync('public/data/theorie.json', 'utf8')) as Record<string, string>
const t = makeTheory(raw, OPENINGS.flatMap((o) => openingLines(o)))
const moves = (s: string) => playMoves(START_FEN, s.split(' '))
/** Gleichstand, außer an den genannten Stellen */
const evals = (n: number, cps: Record<number, number> = {}, best: Record<number, string> = {}): PlyEval[] => Array.from({ length: n + 1 }, (_, i) => ({ cp: cps[i] ?? 0, mate: null, best: best[i] ?? null, pv: [], alts: [] }))
const run = (s: string, me: 'w' | 'b', e?: PlyEval[], report?: Partial<GameReport>) => {
  const m = moves(s)
  return theoryOf({ myColor: me, evals: e ?? evals(m.length), startFen: undefined, report: report as GameReport }, m, t)
}

describe('Theorie verlassen', () => {
  it('nennt den üblichen Zug mit Erklärung und spielt weiter, bis ich wieder dran war', () => {
    const { slip, end } = run('e4 e5 Nf3 Nc6 Bc4 Nh6 d4', 'b', evals(7, { 6: 120 }))
    expect(end).toBe(5)
    expect(slip).toMatchObject({ ply: 5, san: 'Bc5', worse: true, learned: false })
    expect(slip!.why).not.toBe('')
    expect(slip!.line.length % 2).toBe(1)
    expect(() => playMoves(moves('e4 e5 Nf3 Nc6 Bc4').at(-1)!.after, slip!.line)).not.toThrow()
  })
  it('sagt nichts, wenn der Gegner zuerst abweicht', () => {
    expect(run('e4 e5 Nf3 Nc6 Bc4 Nh6 d4', 'w')).toEqual({ slip: null, end: 5 })
  })
  it('schlägt keinen Zug vor, den Stockfish hier nicht gut findet', () => {
    // 3... f5 steht in der Liste, ist aber kein guter Rat
    expect(run('e4 e5 Nf3 Nc6 d3 d6', 'b', evals(6, {}, { 5: 'g8f6' }))).toEqual({ slip: null, end: 5 })
  })
  it('ein bekannter, aber schwacher Zug zählt auch als Abweichung', () => {
    expect(run('e4 e5 Nf3 f6', 'b', evals(4, { 4: 150 })).slip).toMatchObject({ ply: 3, san: 'Nc6', worse: true })
  })
  it('Gelerntes geht vor: auch wenn der Zug sonst Theorie wäre', () => {
    const { slip } = run('e4 e5 Nf3 Nc6 Bc4', 'w', undefined, { leftBookAt: 4, bookExpected: ['d4'] })
    expect(slip).toMatchObject({ ply: 4, san: 'd4', learned: true, worse: false })
  })
  it('keine Theorie bei Partien ab einer eigenen Stellung', () => {
    expect(theoryOf({ myColor: 'w', evals: [], startFen: 'x', report: undefined }, moves('a3'), t)).toEqual({ slip: null, end: null })
  })
  it('zum Üben: erst die Züge der Partie, dann die Theorie', () => {
    const m = moves('e4 e5 Nf3 Nc6 Bc4 Nh6'), slip = run('e4 e5 Nf3 Nc6 Bc4 Nh6', 'b', evals(6, { 6: 120 })).slip!
    const line = theoryLine(m, slip, 'b', t, 'Italienisch')
    expect(line.steps.slice(0, 6).map((s) => s.san)).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5'])
    expect(line.steps.at(-1)!.mine).toBe(true)
  })
  it('gleiche Abweichungen zählen zusammen, gleich gute Züge fehlen', () => {
    const game = (s: string, cps: Record<number, number>) => { const m = moves(s); return { g: { myColor: 'b' as const, evals: evals(m.length, cps), startFen: undefined, report: undefined }, moves: m } }
    const bad = game('e4 e5 Nf3 Nc6 Bc4 Nh6', { 6: 120 }), other = game('e4 e5 Nf3 f6', { 4: 150 }), fine = game('e4 e5 Nf3 Nc6 Bc4 Nh6', {})
    expect(theorySlips([other, bad, fine, bad], t).map((x) => [x.slip.san, x.times])).toEqual([['Bc5', 2], ['Nc6', 1]])
  })
})

describe('Geübte Theorie', () => {
  beforeEach(async () => { await Promise.all(db.tables.map((x) => x.clear())) })
  it('wird nur abgefragt, wenn man die Eröffnung lernt oder kann', async () => {
    const line = openingLines(OPENINGS.find((o) => o.id === 'schottisch')!)[0]!, step = line.steps.find((s) => s.san === 'd4')!
    for (const o of OPENINGS) await setOpeningMode(o.id, 'aus')
    expect(await rememberTheory('w', step, false)).toBe(false)
    expect(await db.cards.count()).toBe(0)
    await setOpeningMode('schottisch', 'lernen')
    expect(await rememberTheory('w', step, true)).toBe(true)
    expect(await db.cards.toCollection().first()).toMatchObject({ kind: 'opening', opening: { openingId: 'schottisch', san: 'd4' } })
  })
})
