import { describe, expect, it } from 'vitest'
import { Chess, posKey, toGerman, tryMove, formatLine, START_FEN } from '../src/lib/chess'
import { discoveredTarget, forkTargets, hangingSquares, isBackRankMate, lineTactics, undefended, winningCaptures } from '../src/lib/facts'

describe('Notation', () => {
  it('übersetzt ins Deutsche', () => {
    expect(toGerman('Nf3')).toBe('Sf3')
    expect(toGerman('Qxb7+')).toBe('Dxb7+')
    expect(toGerman('bxa8=Q#')).toBe('bxa8=D#')
    expect(toGerman('O-O')).toBe('O-O')
    expect(formatLine(START_FEN, ['e2e4', 'e7e5', 'g1f3'])).toBe('1. e4 e5 2. Sf3')
  })
  it('erkennt Zugumstellungen', () => {
    const a = new Chess(), b = new Chess()
    for (const m of ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6']) a.move(m)
    for (const m of ['c4', 'Nf6', 'Nc3', 'e6', 'd4', 'd5']) b.move(m)
    expect(posKey(a.fen())).toBe(posKey(b.fen()))
  })
})

describe('Fakten', () => {
  it('findet eine hängende Figur, aber keine gedeckte', () => {
    // Läufer f4 greift den ungedeckten Springer e5 an; der Turm d8 ist gedeckt
    const fen = '3rk3/8/8/4n3/5B2/8/8/3RK3 w - - 0 1'
    expect(hangingSquares(fen, 'b')).toEqual(['e5'])
    expect(winningCaptures(fen)[0]!.move.san).toBe('Bxe5')
  })
  it('zählt Schlagfolgen: gedeckter Bauer kostet die Dame', () => {
    expect(hangingSquares('4k3/2p5/3p4/8/8/8/3Q4/4K3 w - - 0 1', 'b')).toEqual([])
  })
  it('findet ungedeckte Figuren', () => {
    expect(undefended('4k3/8/8/4n3/8/3p4/8/4K2R w - - 0 1', 'b')).toEqual(['e5'])
  })
  it('erkennt eine Springergabel', () => {
    const m = tryMove('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')!
    expect(forkTargets(m).sort()).toEqual(['a8', 'e8'])
    // steht der Springer ein, ist es keine Gabel
    expect(forkTargets(tryMove('r2qk3/8/8/3N4/8/8/8/4K3 w - - 0 1', 'd5c7')!)).toEqual([])
  })
  it('unterscheidet Fesselung und Spieß', () => {
    expect(lineTactics('4k3/8/2n5/1B6/8/8/8/4K3 w - - 0 1', 'w')).toMatchObject([{ kind: 'pin', front: 'c6', back: 'e8' }])
    expect(lineTactics('4q3/8/2k5/1B6/8/8/8/4K3 b - - 0 1', 'w')).toMatchObject([{ kind: 'skewer', front: 'c6', back: 'e8' }])
  })
  it('erkennt Abzug und Grundreihenmatt', () => {
    expect(discoveredTarget(tryMove('4k3/8/8/8/4N3/8/8/K3R3 w - - 0 1', 'e4c5')!)).toMatchObject({ by: 'e1', target: 'e8' })
    expect(isBackRankMate(tryMove('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', 'e1e8')!)).toBe(true)
  })
})
