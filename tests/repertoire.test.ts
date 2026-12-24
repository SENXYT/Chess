import { describe, expect, it } from 'vitest'
import { playMoves, START_FEN } from '../src/lib/chess'
import { OPENINGS, SIGNATURE } from '../src/data/openings'
import { cardId, drillItems, linesToPgn, openingLines, parseMoves, pgnToLines, positionBook, progress, openingMode, splitPgn } from '../src/lib/repertoire'

const all = OPENINGS.map((o) => openingLines(o))
const name = (id: string) => id

describe('Repertoire', () => {
  it('hat vier Start-Eröffnungen und acht weitere, ohne etwas als bekannt vorauszusetzen', () => {
    expect(OPENINGS.filter((o) => o.group === 'start').map((o) => o.id)).toEqual(['schottisch', 'london', 'caro-kann', 'damengambit_abgelehnt'])
    expect(OPENINGS.filter((o) => o.group === 'spaeter')).toHaveLength(8)
    for (const o of OPENINGS) expect(openingMode(o, undefined, false)).toBe(o.group === 'start' ? 'lernen' : 'aus')
    for (const o of OPENINGS) {
      expect(o.traps.length, o.id).toBeGreaterThan(0)
      expect(o.lines.length, o.id).toBeGreaterThanOrEqual(3)
    }
  })
  it('erklärt jeden eigenen Zug', () => {
    for (const lines of all) for (const l of lines) for (const s of l.steps) if (s.mine) expect(s.why, `${l.id} ${s.san}`).not.toBe('')
  })
  it('fragt gemeinsame Stellungen nur einmal ab', () => {
    const lines = all[0]!
    const items = drillItems(lines, name)
    const own = lines.flatMap((l) => l.steps).filter((s) => s.mine).length
    expect(items.size).toBeLessThan(own)
    expect([...items.values()].filter((i) => i.before.length === 0)).toHaveLength(1)
  })
  it('erkennt Zugumstellungen (3…Sxd4 und 3…exd4 führen nach Dxd4 zusammen)', () => {
    const mk = (id: string, moves: string) => ({ id, openingId: 'schottisch', color: 'w' as const, name: id, moves: parseMoves(moves), createdAt: 0, override: false })
    const lines = openingLines(OPENINGS[0]!, [mk('a', 'e4 e5 Nf3 Nc6 d4 Nxd4 Nxd4 exd4 Qxd4 d6 Nc3')])
    const a = lines.find((l) => l.id === 'a')!.steps.at(-1)!
    const b = lines.find((l) => l.id === 'sco-3')!.steps.find((s) => s.san === 'Nc3')!
    expect(cardId('w', a.key, a.san)).toBe(cardId('w', b.key, b.san))
    expect(a.why).toBe(b.why)
  })
  it('hält 1. e4 und 1. d4 auseinander', () => {
    const book = positionBook([...all[0]!, ...all[1]!])
    const start = [...book.entries()].find(([k]) => k.startsWith('w|rnbqkbnr/pppppppp'))![1]
    expect(start.map((x) => x.san).sort()).toEqual(['d4', 'e4'])
  })
  it('schaltet Varianten nacheinander frei', () => {
    const lines = all[0]!
    const p0 = progress(lines, new Map(), new Map(), () => false)
    expect(p0.map((x) => x.state).slice(0, 3)).toEqual(['neu', 'gesperrt', 'gesperrt'])
    const p1 = progress(lines, new Map([[lines[0]!.id, { id: lines[0]!.id, unlocked: true, learnedAt: 1 }]]), new Map(), () => false)
    expect(p1.map((x) => x.state).slice(0, 3)).toEqual(['gelernt', 'neu', 'gesperrt'])
  })
  it('beachtet, was man laut eigener Angabe schon kann', () => {
    const lines = all[0]!
    const known = progress(lines, new Map(), new Map(), () => false, true)
    expect(new Set(known.map((x) => x.state))).toEqual(new Set(['bekannt']))
    const one = progress(lines, new Map([[lines[0]!.id, { id: lines[0]!.id, unlocked: true, knownAt: 5 }]]), new Map(), () => false)
    expect(one.map((x) => x.state).slice(0, 3)).toEqual(['bekannt', 'neu', 'gesperrt'])
    const o = OPENINGS[5]!
    expect(openingMode(o, undefined, true)).toBe('lernen') // schon begonnen
    expect(openingMode(o, { id: o.id, unlocked: true }, false)).toBe('lernen') // früher freigeschaltet
    expect(openingMode(o, { id: o.id, unlocked: true, mode: 'kann', at: 1 }, true)).toBe('kann')
  })
  it('hat für jede Eröffnung ein eigenes Erkennungsbild', () => {
    expect(new Set(Object.values(SIGNATURE).map((m) => playMoves(START_FEN, m).at(-1)!.after)).size).toBe(OPENINGS.length)
    // Das Bild kommt in den eigenen Varianten auch wirklich vor
    OPENINGS.forEach((o, i) => expect(all[i]!.some((l) => SIGNATURE[o.id]!.every((san, n) => l.steps[n]?.san === san)), o.id).toBe(true))
  })
})

describe('PGN', () => {
  it('Export und Import ergeben dieselben Züge und Erklärungen', () => {
    const back = pgnToLines(linesToPgn('Schottisch', all[0]!))
    expect(back.map((l) => l.moves.map((m) => m.san))).toEqual(all[0]!.map((l) => l.steps.map((s) => s.san)))
    expect(back[0]!.moves[0]!.why).toBe(all[0]![0]!.steps[0]!.why)
  })
  it('macht aus Nebenvarianten eigene Varianten', () => {
    const l = pgnToLines('1. d4 d5 (1... Nf6 2. Bf4 {gut} g6) 2. Bf4! *')
    expect(l.map((x) => x.moves.map((m) => m.san).join(' '))).toEqual(['d4 Nf6 Bf4 g6', 'd4 d5 Bf4'])
  })
  it('meldet unerlaubte Züge und trennt mehrere Partien', () => {
    expect(() => pgnToLines('1. e4 e5 2. Ke3')).toThrow(/Unerlaubter Zug/)
    expect(splitPgn('[Event "A"]\n[Site "x"]\n\n1. e4 *\n\n[Event "B"]\n\n1. d4 *')).toHaveLength(2)
  })
})
