import { describe, expect, it } from 'vitest'
import { START_FEN } from '../src/lib/chess'
import { addPremove, playPremove, withPremoves } from '../src/lib/premove'

const BLACK = 'r3k2r/8/8/8/8/8/P6P/R3K2R b KQkq - 0 1'
const WHITE = BLACK.replace(' b ', ' w ')

describe('Züge vorziehen', () => {
  it('zeigt mehrere Züge hintereinander, ohne den Zugwechsel zu ändern', () => {
    const start = START_FEN.replace(' w ', ' b ')
    expect(withPremoves(start, [])).toBe(start)
    expect(withPremoves(start, [{ from: 'g1', to: 'f3' }, { from: 'f3', to: 'e5' }])).toBe(start.replace('8/8/8/8', '8/4N3/8/8').replace('RNBQKBNR', 'RNBQKB1R'))
  })
  it('stellt bei der Rochade auch den Turm um, egal wie weit der König gezogen wird', () => {
    for (const to of ['g1', 'h1']) {
      expect(withPremoves(BLACK, [{ from: 'e1', to }])).toContain('/R4RK1 b')
      expect(playPremove(WHITE, { from: 'e1', to })?.san).toBe('O-O')
    }
    for (const to of ['c1', 'a1']) {
      expect(withPremoves(BLACK, [{ from: 'e1', to }])).toContain('/2KR3R b')
      expect(playPremove(WHITE, { from: 'e1', to })?.san).toBe('O-O-O')
    }
  })
  it('merkt sich bei der Rochade das Feld, auf dem der König landet', () => {
    expect(addPremove(BLACK, [], { from: 'e1', to: 'h1' })).toEqual([{ from: 'e1', to: 'g1' }])
    expect(addPremove(BLACK, [{ from: 'a2', to: 'a3' }], { from: 'h1', to: 'f1' })).toEqual([{ from: 'a2', to: 'a3' }, { from: 'h1', to: 'f1' }])
  })
  it('verwandelt Bauern in eine Dame', () => {
    const fen = '8/P6k/8/8/8/8/8/K7 b - - 0 1'
    expect(withPremoves(fen, [{ from: 'a7', to: 'a8' }])).toBe('Q7/7k/8/8/8/8/8/K7 b - - 0 1')
    expect(playPremove(fen.replace(' b ', ' w '), { from: 'a7', to: 'a8' })?.san).toBe('a8=Q')
  })
  it('spielt nur, was in der echten Stellung erlaubt ist', () => {
    expect(playPremove(START_FEN, { from: 'e2', to: 'd3' })).toBeNull()
    expect(playPremove(START_FEN, { from: 'e4', to: 'e5' })).toBeNull()
    expect(playPremove(START_FEN, { from: 'g1', to: 'f3' })?.san).toBe('Nf3')
  })
})
