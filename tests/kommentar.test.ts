import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { playMoves, START_FEN, tryMove } from '../src/lib/chess'
import { asRival, barValue, gameComment, improvedAccuracy, liveComment, puzzleGoal, rivalTalk, verdictOf, withoutSolution } from '../src/lib/comment'
import type { GameRow, MoveClass, PlyEval } from '../src/lib/db'
import { explainGood } from '../src/lib/explain'
import { CLASS_ORDER } from '../src/lib/eval'
import { spokenForm } from '../src/lib/stimme'

const ev = (cp: number | null, pv: string[] = [], mate: number | null = null): PlyEval => ({ cp, mate, best: pv[0] ?? null, pv, alts: [] })
const moves = playMoves(START_FEN, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
const evals = [ev(20, ['e2e4']), ev(20, ['e7e5']), ev(20, ['g1f3']), ev(10, ['g8f6']), ev(10, ['g1f3']), ev(-20, ['g7g6', 'h5f3']), ev(null, ['h5f7'], 1), ev(10_000)]
const row = (myColor: 'w' | 'b') => {
  const g = { id: 'x', myColor, result: '1-0', evals, moves: moves.map((m) => m.san), white: 'A', black: 'B' } as unknown as GameRow
  return { ...g, report: buildReport(g, moves, evals, [], () => false) }
}

describe('Balken neben dem Brett', () => {
  it('zeigt Zahl und Worte zur selben Seite', () => {
    expect(barValue(ev(-120, ['e7e5']))).toMatchObject({ short: '1,2', words: 'Schwarz steht etwas besser' })
    expect(barValue(ev(-120, ['e7e5'])).white).toBeLessThan(50)
    expect(barValue(ev(0, ['e7e5']))).toEqual({ white: 50, short: '0,0', words: 'Ungefähr ausgeglichen' })
    expect(barValue(ev(1234, ['e7e5'])).short).toBe('12')
  })
  it('unterscheidet mögliches Matt und Matt auf dem Brett', () => {
    expect(barValue(evals[6]!)).toEqual({ white: 100, short: 'M1', words: 'Weiß kann im nächsten Zug mattsetzen' })
    expect(barValue(ev(null, ['e7e5'], -3))).toEqual({ white: 0, short: 'M3', words: 'Schwarz kann in 3 Zügen mattsetzen' })
    expect(barValue(evals[7]!)).toEqual({ white: 100, short: 'M', words: 'Schachmatt: Weiß hat gewonnen' })
  })
})

describe('Der Coach kommentiert jeden Zug', () => {
  it('nennt beim eigenen Fehler den Grund und hält den besseren Zug bereit', () => {
    const c = gameComment(row('b'), moves, 5)
    expect(c).toMatchObject({ cls: 'blunder', mine: true, isError: true, verdict: 'Das war ein schwerer Fehler.' })
    expect(c.why.join(' ')).toMatch(/Danach kann der Gegner in einem Zug mattsetzen/)
    expect(c.better!.move.san).toBe('g6')
    expect(c.reply!.san).toBe('Qxf7#')
    expect(c.chance[0]).toBeGreaterThan(c.chance[1])
  })
  it('hat zu jedem Zug der Partie etwas zu sagen, aus beiden Blickwinkeln', () => {
    for (const color of ['w', 'b'] as const) moves.forEach((_, i) => expect(gameComment(row(color), moves, i).verdict).toBeTruthy())
    expect(gameComment(row('w'), moves, 5).verdict).toBe('Der Gegner hat hier einen schweren Fehler gemacht.')
  })
  it('verrät den besseren Zug nicht vor der Frage', () => {
    expect(withoutSolution(['Hier gab es Matt in 2 Zügen: Dame nach h7 ist der Anfang.', 'Der Zug lässt eine Chance liegen. Du konntest den Turm auf a8 schlagen.', 'Vorher stand er sicher.']))
      .toEqual(['Hier gab es Matt in 2 Zügen.', 'Der Zug lässt eine Chance liegen.', 'Vorher stand er sicher.'])
  })
  it('rechnet die Genauigkeit mit den verbesserten Zügen neu', () => {
    const g = row('b')
    expect(improvedAccuracy(g.report, g.evals, moves, 'b', new Set())).toBeCloseTo(g.report.accuracy)
    expect(improvedAccuracy(g.report, g.evals, moves, 'b', new Set([5]))).toBeGreaterThan(g.report.accuracy + 10)
  })
  it('kann jede Einstufung aussprechen', () => {
    for (const c of CLASS_ORDER) for (const mine of [true, false]) expect(spokenForm(verdictOf(c as MoveClass, mine))).toBeTruthy()
  })
})

describe('Gegen den Coach spielen', () => {
  it('bewertet den eigenen Zug und verrät dabei nichts Besseres', () => {
    const m = moves[5]!
    const c = liveComment(m, 'g7g6', { cp: 20, mate: null }, { cp: null, mate: -1 }, ['g7g6'], ['h5f7'], false)
    expect(c).toMatchObject({ cls: 'blunder', loss: expect.any(Number) })
    expect(c.why.join(' ')).toMatch(/mattsetzen/)
    expect(c.why.join(' ')).not.toMatch(/g6/)
    expect(liveComment(moves[0]!, 'd2d4', { cp: 30, mate: null }, { cp: 25, mate: null }, [], ['e7e5'], true).cls).toBe('book')
  })
  it('nennt eine verschenkte Dame auch in verlorener Stellung einen Fehler und keinen Tausch', () => {
    const q = tryMove('r3k3/1p6/2n5/8/8/1Q6/8/4K3 w - - 0 1', 'Qxb7')!
    const c = liveComment(q, 'b3e6', { cp: -700, mate: null }, { cp: -1500, mate: null }, [], ['c6a5', 'b7a8'], false)
    expect(c.cls).toBe('inaccuracy') // die Dame bleibt stehen, also nichts verschenkt
    const r = tryMove('1r2k3/1p6/8/8/8/1Q6/8/4K3 w - - 0 1', 'Qxb7')!
    const x = liveComment(r, 'b3e6', { cp: -700, mate: null }, { cp: -1500, mate: null }, [], ['b8b7'], false)
    expect(x).toMatchObject({ cls: 'mistake', verdict: 'Das war ein Fehler.' })
    expect(x.why[0]).toBe('Danach kann ich deine Dame auf b7 mit dem Turm schlagen. Sie ist nicht gedeckt.')
    expect(explainGood(r.before, ['b3b7', 'b8b7']).join(' ')).not.toMatch(/getauscht/)
  })
  it('sagt, was er droht, und gibt eigene Fehler zu', () => {
    expect(rivalTalk(moves[4]!, 'b', 0)).toEqual(['Pass auf: Ich drohe, dich mattzusetzen.'])
    expect(rivalTalk(moves[5]!, 'w', 40)).toEqual(['Mein letzter Zug war ein Fehler. Siehst du, wie du ihn ausnutzt?'])
    expect(rivalTalk(moves[1]!, 'w', 0)).toEqual([])
    const m = tryMove('4k3/8/8/3n4/8/8/8/R3K3 b - - 0 1', 'Nc3')!
    expect(rivalTalk(m, 'w', 0)).toEqual([])
    const ich = asRival(['Der Gegner kann deine Dame auf h7 mit dem Turm schlagen.', 'Danach kann der Gegner in 2 Zügen mattsetzen.'])
    expect(ich).toEqual(['Danach kann ich deine Dame auf h7 mit dem Turm schlagen.', 'Danach kann ich dich in 2 Zügen mattsetzen.'])
    expect(ich.map(spokenForm)).toEqual(['Danach kann ich deine Dame schlagen.', 'Danach kann ich dich in zwei Zügen mattsetzen.'])
    expect(liveComment(tryMove(START_FEN, 'a4')!, 'e2e4', { cp: 60, mate: null }, { cp: -90, mate: null }, [], [], false).why[0]).toBe('Vorher stand es gleich, jetzt stehst du etwas schlechter.')
    for (const t of ['deine Dame', 'deinen Turm', 'deinen Läufer', 'deinen Springer', 'deinen Bauern']) expect(spokenForm(`Pass auf: Ich drohe, ${t} zu schlagen.`)).toBeTruthy()
  })
})

it('sagt bei Aufgaben das Ziel, aber keinen Zug', () => {
  expect(puzzleGoal({ themes: ['short', 'mate', 'mateIn2'] })).toBe('Setze in zwei Zügen matt')
  expect(puzzleGoal({ themes: ['crushing', 'fork'] })).toBe('Hol dir einen entscheidenden Vorteil')
  expect(puzzleGoal({ themes: ['mate', 'mateIn5'] })).toBe('Setze deinen Gegner matt')
  for (const themes of [['mateIn1'], ['mateIn2'], ['mateIn3'], ['mateIn4'], ['mate'], ['equality'], ['crushing'], ['advantage'], []]) expect(spokenForm(`${puzzleGoal({ themes })}.`)).toBeTruthy()
})
