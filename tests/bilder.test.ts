import { describe, expect, it } from 'vitest'
import * as bilder from '../src/data/bilder'
import { Chess, tryMove } from '../src/lib/chess'
import { at, busiest, placed } from '../src/lib/crop'

describe('Bilder', () => {
  it('Gabel: Der Springer gibt Schach und greift den Turm an', () => {
    const c = new Chess(bilder.GABEL.fen)
    expect(c.isCheck()).toBe(true)
    expect(c.attackers('a8', 'w')).toEqual(['c7'])
    expect(c.attackers('e8', 'w')).toEqual(['c7'])
  })
  it('Endspiel ist matt, die Dame hängt, der schlechte Zug verliert den Springer', () => {
    expect(new Chess(bilder.ENDSPIEL.fen).isCheckmate()).toBe(true)
    const m = tryMove(bilder.HAENGT.fen, 'f3g5')!
    expect(m.captured).toBe('q')
    expect(new Chess(m.after).attackers('g5', 'b')).toEqual([])
    expect(tryMove(tryMove(bilder.FEHLER.fen, 'f3g5')!.after, 'd8g5')!.captured).toBe('n')
  })
})

describe('Ausschnitt', () => {
  const { fen } = bilder.GABEL
  it('nimmt die wichtigen Felder immer mit, aus beiden Sichten', () => {
    for (const side of ['w', 'b'] as const) {
      const v = busiest(fen, 5, 3, side, ['c7', 'a8', 'e8'])
      for (const s of ['c7', 'a8', 'e8']) {
        const p = at(s, side)
        expect(p.x >= v.x && p.x < v.x + 5 && p.y >= v.y && p.y < v.y + 3).toBe(true)
      }
    }
  })
  it('bleibt auf dem Brett und dreht für Schwarz', () => {
    const v = busiest(fen, 4, 3)
    expect(v.x >= 0 && v.x <= 4 && v.y >= 0 && v.y <= 5).toBe(true)
    expect(at('a1', 'w')).toEqual({ x: 0, y: 7 })
    expect(at('a1', 'b')).toEqual({ x: 7, y: 0 })
    expect(placed(fen, 'b')).toHaveLength(placed(fen).length)
  })
})
