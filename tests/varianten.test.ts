import { describe, expect, it } from 'vitest'
import { OPENINGS } from '../src/data/openings'
import { replyKind } from '../src/lib/antworten'
import { openingLines } from '../src/lib/repertoire'
import { newCard, schedule } from '../src/lib/srs'
import { addDays, dayStart } from '../src/lib/time'

describe('Geänderte Varianten', () => {
  it('Ist eine Variante entfernt, behalten die anderen ihre Erklärungen', () => {
    for (const o of OPENINGS) {
      const l = o.lines[0]!
      const rest = openingLines(o, [{ id: l.id, openingId: o.id, color: o.color, name: l.name, moves: [], createdAt: 0, override: true, hidden: true }])
      expect(rest.some((x) => x.id === l.id)).toBe(false)
      for (const x of rest) for (const s of x.steps) if (s.mine) expect(s.why, `${x.id} ${s.san}`).not.toBe('')
    }
  })
  it('Wer am Tag des Lernens danebenliegt, wird morgen wieder gefragt', () => {
    const t = new Date(2026, 11, 30, 10).getTime()
    const learned = schedule(newCard('a', 'opening', {}, t), 'good', t)
    expect(learned.due).toBeGreaterThan(addDays(dayStart(t), 1))
    const wrong = schedule(learned, 'again', t + 600_000)
    expect(wrong.due).toBe(addDays(dayStart(t), 1))
    expect(schedule(wrong, 'good', t + 900_000)).toEqual(wrong)
  })
  it('Steht der Gegner schon auf Verlust, heißt sein Zug nicht „geht auch“', () => {
    const r = { san: 'a6', share: 30, before: { cp: -700, mate: null }, after: { cp: -720, mate: null }, pv: ['d2d4'] }
    expect(replyKind('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', r, 'w')).toBe('verloren')
  })
})
