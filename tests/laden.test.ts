import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../src/lib/db'
import { gameNumber, importPgnText, parseGame } from '../src/lib/import'
import { saveSettings } from '../src/lib/settings'

const pgn = (head: Record<string, string>, moves: string) => `${Object.entries(head).map(([k, v]) => `[${k} "${v}"]`).join('\n')}\n\n${moves}`

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

describe('Partien lesen', () => {
  it('nimmt keine unmöglichen Stellungen an, daran stürzt Stockfish ab', () => {
    const moves = '1. Re2+ Kd7 2. Rd2+ Ke6'
    expect(parseGame(pgn({ SetUp: '1', FEN: '4k3/8/8/8/8/8/8/4RK2 w - - 0 1' }, moves), '', 'pgn', 0)).toBeNull()
    expect(parseGame(pgn({ SetUp: '1', FEN: '4k3/8/8/8/8/8/8/R4K2 w - - 0 1' }, '1. Re1+ Kd7 2. Rd1+ Ke6'), '', 'pgn', 0)).not.toBeNull()
  })
  it('erkennt die Nummer auch mit Zusatz im Link', () => {
    expect(['https://www.chess.com/game/live/9007/review', 'https://www.chess.com/game/live/9007', 'https://lichess.org/abcd1234/black', 'https://www.chess.com/game/da0f2dea-03d2'].map(gameNumber)).toEqual(['9007', '9007', 'abcd1234', 'da0f2dea-03d2'])
  })
  it('ohne Kopfzeilen: Matt entscheidet das Ergebnis, und niemand heißt „?“', () => {
    expect(parseGame('1. f3 e5 2. g4 Qh4#', '', 'pgn', 0)).toMatchObject({ result: '0-1', white: 'Weiß', black: 'Schwarz' })
  })
  it('sucht die eigene Seite unter allen gespeicherten Namen', async () => {
    await saveSettings({ lichessUser: 'anna_l', chesscomUser: 'anna_c' })
    const { ids } = await importPgnText(pgn({ White: 'bert', Black: 'Anna_C', Result: '0-1' }, '1. f3 e5 2. g4 Qh4#'), 'anna_l', false)
    expect((await db.games.get(ids[0]!))!.myColor).toBe('b')
  })
})
