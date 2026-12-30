import { describe, expect, it } from 'vitest'
import * as bilder from '../src/data/bilder'
import { Chess, tryMove } from '../src/lib/chess'
import { at, busiest, placed, tall } from '../src/lib/crop'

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
  it('hohes Bild: seitlich fehlt nichts, die wichtigen Felder sind ganz zu sehen', () => {
    for (const p of [bilder.HAENGT, bilder.GABEL, bilder.FEHLER])
      for (const ratio of [1, 1.09, 1.2, 1.29, 1.5, 1.7]) {
        const must = p.arrows!.flatMap((a) => [a.from, a.to]), side = p.side ?? 'w'
        const { view: [x, y], rows, bottom } = tall(p.fen, 5, ratio, side, must)
        expect(rows).toBeGreaterThanOrEqual(Math.min(8, 5 * ratio - 0.02))
        expect(x >= 0 && x + 5 <= 8 && y >= 0 && y + rows <= 8).toBe(true)
        // Der sichtbare Teil: oben oder unten bündig
        const [from, to] = bottom ? [y + rows - 5 * ratio, y + rows] : [y, y + 5 * ratio]
        for (const q of must.map((sq) => at(sq, side))) expect(q.x >= x && q.x < x + 5 && q.y >= from - 0.02 && q.y + 1 <= to + 0.02, `${p.label} ${ratio}`).toBe(true)
      }
  })
})
