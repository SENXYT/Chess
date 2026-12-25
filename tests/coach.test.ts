import { describe, expect, it } from 'vitest'
import { buildReport } from '../src/lib/analysis'
import { COACHES, SAY_KEYS } from '../src/data/coaches'
import { coachById, gameStory, pickFresh, say, sayMove } from '../src/lib/coach'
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
      expect(new Set(Array.from({ length: 400 }, (_, i) => say(c.id, 'richtig', `p${i}`))).size).toBe(c.lines.richtig.length)
    }
  })
  it('wiederholt keinen Spruch, bevor die anderen dran waren', () => {
    const options = ['a', 'b', 'c', 'd', 'e', 'f'], used: string[] = [], out: string[] = []
    for (let i = 0; i < 300; i++) out.push(pickFresh(options, used))
    expect(new Set(out.slice(0, 6)).size).toBe(6)
    // Zwischen zwei gleichen liegen immer mindestens drei andere
    out.forEach((x, i) => expect(out.slice(i + 1, i + 4)).not.toContain(x))
    expect(pickFresh(['a', 'b'], ['a', 'b'])).toBe('a')
    expect(pickFresh(['a', 'b'], ['b', 'a'])).toBe('b')
  })
  it('hat für die häufigsten Anlässe genug Auswahl und keinen Spruch doppelt', () => {
    for (const c of COACHES) {
      expect(c.lines.richtig.length, c.id).toBeGreaterThanOrEqual(10)
      expect(c.lines.falsch.length, c.id).toBeGreaterThanOrEqual(10)
      const all = Object.values(c.lines).flat()
      expect(new Set(all).size, c.id).toBe(all.length)
    }
  })
  it('geht bei fortlaufenden Zahlen alle Sprüche der Reihe nach durch', () => {
    for (const c of COACHES) expect(new Set(c.lines.hallo.map((_, i) => say(c.id, 'hallo', 20_000 + i))).size).toBe(c.lines.hallo.length)
  })
  it('behauptet in Sprüchen nichts über die Stellung', () => {
    for (const c of COACHES) for (const k of SAY_KEYS) {
      expect(c.lines[k].length, `${c.id} ${k}`).toBeGreaterThan(0)
      for (const l of c.lines[k]) expect(l).not.toMatch(/\b[a-h][1-8]\b|\bMatt\b|Gabel|Fesselung|Schach!/)
    }
  })
  it('versteht noch gespeicherte frühere Trainer', () => {
    expect(coachById('konrad').id).toBe('hook')
    expect(coachById('zeus').id).toBe('thor')
    expect(coachById('grinsekatze').id).toBe('loki')
    expect(coachById('gibtsnicht').id).toBe('merlin')
  })
  it('kommentiert nur auffällige Züge', () => {
    expect(sayMove('blunder', true)).toBe('patzer')
    expect(sayMove('blunder', false)).toBe('geschenk')
    expect(sayMove('good', true)).toBeNull()
  })
})
