import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { COACHES, SAY_KEYS } from '../src/data/coaches'
import { coachById, gameStory, say, sayMove } from '../src/lib/coach'
import { playMoves, START_FEN } from '../src/lib/chess'
import type { GameRow, PlyEval } from '../src/lib/db'

const ev = (cp: number | null, best: string | null = null, mate: number | null = null): PlyEval => ({ cp, mate, best, pv: best ? [best] : [], alts: [] })
/** Schäfermatt: Schwarz patzt mit dem Springerzug */
const game = (myColor: 'w' | 'b', result: GameRow['result']) => {
  const moves = playMoves(START_FEN, ['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
  const evals = [ev(20, 'e2e4'), ev(20, 'e7e5'), ev(20, 'g1f3'), ev(10, 'g8f6'), ev(10, 'g1f3'), ev(-20, 'g7g6'), ev(null, 'h5f7', 1), ev(10_000)]
  const row = { id: 'x', myColor, result, evals, moves: moves.map((m) => m.san), white: 'A', black: 'B' } as unknown as GameRow
  return { row: { ...row, report: buildReport(row, moves, evals, [], () => false) }, moves }
}

describe('Coach', () => {
  it('erzählt die Partie nur aus den Bewertungen und zeigt auf den teuersten Zug', () => {
    const { row, moves } = game('b', '1-0')
    const s = gameStory(row, moves)
    expect(s.result).toBe('verloren')
    expect(s.key).toBe(5)
    expect(s.facts.at(-1)).toMatch(/^Gekippt ist die Partie in Zug 3: Springer nach f6\. Deine Gewinnchance fiel von 5\d % auf 0 %\.$/)
  })
  it('lobt eine Partie ohne Fehler, erfindet aber keinen Wendepunkt', () => {
    const { row, moves } = game('w', '1-0')
    const s = gameStory(row, moves)
    expect(s).toMatchObject({ result: 'gewonnen', key: null })
    expect(s.facts.join(' ')).toMatch(/nie in ernster Gefahr.*keinen/)
  })
  it('sagt zum selben Anlass immer dasselbe und wechselt sonst ab', () => {
    for (const c of COACHES) {
      expect(say(c.id, 'richtig', 'p1')).toBe(say(c.id, 'richtig', 'p1'))
      expect(new Set(Array.from({ length: 60 }, (_, i) => say(c.id, 'richtig', `p${i}`))).size).toBe(c.lines.richtig.length)
    }
  })
  it('behauptet in Sprüchen nichts über die Stellung', () => {
    for (const c of COACHES) for (const k of SAY_KEYS) {
      expect(c.lines[k].length, `${c.id} ${k}`).toBeGreaterThan(0)
      for (const l of c.lines[k]) expect(l).not.toMatch(/\b[a-h][1-8]\b|\bMatt\b|Gabel|Fesselung|Schach!/)
    }
  })
  it('versteht noch gespeicherte frühere Trainer', () => {
    expect(coachById('konrad').id).toBe('kleopatra')
    expect(coachById('grinsekatze').id).toBe('loki')
    expect(coachById('gibtsnicht').id).toBe('merlin')
  })
  it('kommentiert nur auffällige Züge', () => {
    expect(sayMove('blunder', true)).toBe('patzer')
    expect(sayMove('blunder', false)).toBe('geschenk')
    expect(sayMove('good', true)).toBeNull()
  })
})
