import { describe, expect, it } from 'vitest'
import { TrainerDb } from '../src/lib/db'
import { isSolution, ladderStage, matches, pick, puzzleStart, recentIds, recordAttempt, themeStats, trickOf, unpack, type PackedPuzzle } from '../src/lib/puzzles'
import { currentRating, updateRating } from '../src/lib/rating'
import { dueCards } from '../src/lib/srs'
import { addDays, dayStart } from '../src/lib/time'
import { tryMove } from '../src/lib/chess'
import { findWeaknesses } from '../src/lib/weakness'
import { verdictText } from '../src/lib/judge'
import { parseRow } from '../scripts/puzzle-select'

// Beispielzeilen aus der Beschreibung der Lichess-Datenbank (database.lichess.org)
const CSV = [
  '00sHx,q3k1nr/1pp1nQpp/3p4/1P2p3/4P3/B1PP1b2/B5PP/5K2 b k - 0 17,e8d7 a2e6 d7d8 f7f8,1760,80,83,72,mate mateIn2 middlegame short,https://lichess.org/yyznGmXs/black#34,Italian_Game Italian_Game_Classical_Variation',
  '00sO1,1k1r4/pp3pp1/2p1p3/4b3/P3n1P1/8/KPP2PN1/3rBR1R b - - 2 31,b8c7 e1a5 b7b6 f1d1,998,85,94,293,advantage discoveredAttack master middlegame short,https://lichess.org/vsfFkG0s/black#62,',
]
const rows = CSV.map((l) => parseRow(l)!)
const puzzles = rows.map((r) => unpack(r.packed as PackedPuzzle))

describe('Aufgabenformat', () => {
  it('spielt den ersten Zug automatisch, danach stimmt die Lösung', () => {
    for (const p of puzzles) {
      let fen = puzzleStart(p).after
      for (let i = 1; i < p.moves.length; i++) {
        const m = tryMove(fen, p.moves[i]!)!
        expect(m).not.toBeNull()
        if (i % 2 === 1) expect(isSolution(p, i, m)).toBe(true)
        fen = m.after
      }
    }
    expect(puzzleStart(puzzles[0]!).color).toBe('b')
  })
  it('lässt jedes Matt gelten', () => {
    const p = { id: 'x', fen: '7k/5ppp/8/8/8/8/8/K2QR3 b - - 0 1', moves: ['h8g8', 'e1e8'], rating: 500, themes: ['mateIn1'], openings: [] }
    const start = puzzleStart(p).after
    expect(isSolution(p, 1, tryMove(start, 'd1d8')!)).toBe(true)
    expect(isSolution(p, 1, tryMove(start, 'd1d7')!)).toBe(false)
  })
  it('filtert nach Eröffnung und Motiv', () => {
    expect(matches(puzzles[0]!, { openings: ['Italian_Game'] })).toBe(true)
    expect(matches(puzzles[0]!, { openings: ['Ital'] })).toBe(false)
    expect(matches(puzzles[1]!, { themes: ['discoveredAttack'] })).toBe(true)
  })
  it('bevorzugt Aufgaben nahe der Zielwertung', () => {
    const pool = Array.from({ length: 800 }, (_, i) => ({ ...puzzles[0]!, id: String(i), rating: 400 + i * 2 }))
    const got = pick(pool, { rating: 700, count: 50 })
    const avg = got.reduce((a, p) => a + p.rating, 0) / got.length
    expect(Math.abs(avg - 700)).toBeLessThan(80)
  })
  it('zeigt denselben Trick nicht kurz hintereinander, auch nicht mit vertauschten Farben', () => {
    const mate = (id: string, fen: string, moves: string) => ({ id, fen, moves: moves.split(' '), rating: 600, themes: ['mateIn1'], openings: [] })
    const white = mate('w', '6k1/5ppp/8/8/8/3B4/2Q5/6K1 b - - 0 1', 'g8f8 c2h7')
    const black = mate('b', '6k1/2q5/3b4/8/8/8/5PPP/6K1 w - - 0 1', 'g1f1 c7h2')
    const other = mate('o', '6k1/5ppp/8/8/8/8/8/4R1K1 b - - 0 1', 'h7h6 e1e8')
    expect(trickOf(white)).toBe('mateIn1 qh7')
    expect(trickOf(black)).toBe(trickOf(white))
    expect(pick([white, black, other], { rating: 600, count: 2 }).map((p) => p.id)).toContain('o')
    expect(pick([white, other], { rating: 600, count: 1 }, Math.random, [trickOf(black)])).toEqual([other])
    // Reicht es sonst nicht, kommt er doch
    expect(pick([white, black], { rating: 600, count: 2 })).toHaveLength(2)
  })
})

describe('Taktikwertung', () => {
  it('steigt bei Erfolg, fällt bei Fehlern, reagiert auf schwere Aufgaben stärker', () => {
    const me = { rating: 500, rd: 100 }
    const easy = updateRating(me, 400, 1).rating
    const hard = updateRating(me, 800, 1).rating
    expect(easy).toBeGreaterThan(500)
    expect(hard).toBeGreaterThan(easy)
    expect(updateRating(me, 500, 0).rating).toBeLessThan(500)
  })
  it('pendelt sich bei passender Trefferquote ein', () => {
    let me = { rating: 500, rd: 200 }
    let seed = 1
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = 0; i < 400; i++) me = updateRating(me, me.rating, rnd() < 1 / (1 + 10 ** ((me.rating - 900) / 400)) ? 1 : 0)
    expect(Math.abs(me.rating - 900)).toBeLessThan(130)
  })
})

it('Bewertung eines falschen Zugs nennt den Gegenzug nicht noch einmal', () => {
  const v = { good: false, loss: 30, reply: [], best: [], text: ['Der Gegner antwortet: Springer nach e5, Schach. Kurz darauf verlierst du die Dame.'] }
  expect(verdictText(v)).toEqual(['Kurz darauf verlierst du die Dame.'])
})

describe('Speichern eines Versuchs', () => {
  it('Fehler kommt in drei Tagen wieder, richtige Wiederholung später', async () => {
    const d = new TrainerDb('p1')
    const t = new Date('2026-05-05T18:00:00').getTime()
    const p = puzzles[1]!
    await recordAttempt(p, { correct: false, hints: 0, ms: 20_000, mode: 'mixed', at: t }, d)
    expect((await currentRating(500, d)).rating).toBeLessThan(500)
    expect(await dueCards(['puzzle'], addDays(dayStart(t), 1), d)).toEqual([])
    const spaeter = addDays(dayStart(t), 3)
    const due = await dueCards(['puzzle'], spaeter, d)
    expect(due[0]!.puzzle).toEqual(p)
    await recordAttempt(p, { correct: true, hints: 0, ms: 9000, mode: 'review', at: spaeter }, d)
    expect((await d.cards.get(due[0]!.id))!.due).toBeGreaterThan(addDays(dayStart(t), 30))
    expect((await d.days.toArray()).length).toBe(2)
  })
  it('Gesehenes steht der Reihe nach da, das Neueste zuletzt', async () => {
    const d = new TrainerDb('p2')
    for (const [i, id] of ['a', 'b', 'c', 'a'].entries()) await recordAttempt({ ...puzzles[1]!, id }, { correct: true, hints: 0, ms: 1, mode: 'mixed', at: 1000 + i }, d)
    expect([...(await recentIds(d))]).toEqual(['b', 'c', 'a'])
    // Stellungen aus eigenen Fehlern sind keine Taktikaufgaben und nehmen hier keinen Platz weg
    await d.attempts.add({ at: 2000, puzzleId: 'mi:partie:7', rating: 0, themes: [], correct: true, hints: 0, ms: 1, mode: 'review' })
    expect([...(await recentIds(d, 1))]).toEqual(['a'])
  })
  it('Lernreihenfolge geht erst weiter, wenn das Motiv sitzt', () => {
    const a = Array.from({ length: 15 }, (_, i) => ({ at: i, puzzleId: String(i), rating: 500, themes: ['hangingPiece'], correct: i > 1, hints: 0, ms: 1, mode: 'mixed' as const }))
    expect(ladderStage(themeStats(a))).toBe(1)
    expect(ladderStage(themeStats(a.slice(0, 10)))).toBe(0)
  })
  it('wertet die zeitlich letzten Versuche aus, auch wenn sie nach dem Abgleich zweier Geräte durcheinander gespeichert sind', () => {
    const row = (at: number, correct: boolean) => ({ at, puzzleId: `p${at}`, rating: 600, themes: ['fork'], correct, hints: 0, ms: 1, mode: 'mixed' as const })
    const neu = Array.from({ length: 40 }, (_, i) => row(1000 + i, true)), alt = Array.from({ length: 40 }, (_, i) => row(i, false))
    expect(themeStats([...neu, ...alt]).get('fork')!.rate).toBe(1)
    expect(findWeaknesses([...neu, ...alt], [], 600)).toEqual([])
    expect(findWeaknesses([...alt.map((x) => ({ ...x, at: x.at + 5000 })), ...neu], [], 600)[0]?.key).toBe('fork')
  })
})
