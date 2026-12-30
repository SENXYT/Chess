import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../src/lib/db'
import { importCopied, sharedLink } from '../src/lib/teilen'

const NOW = Date.parse('2026-12-29T22:00:00Z')
const DE = 'Schauen Sie sich dieses #Schachspiel an: Anna_08 gegen bert-8 - https://www.chess.com/game/9007'
const pgn = (white: string, black: string, time: string, link: string, moves = '1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7#') =>
  `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${white}"]\n[Black "${black}"]\n[Result "1-0"]\n[UTCDate "2026.12.29"]\n[UTCTime "${time}"]\n[Link "https://www.chess.com/game/live/${link}"]\n\n${moves} 1-0`
const row = (n: number, white: string, black: string, time = `10:00:${String(n % 60).padStart(2, '0')}`) => ({ url: `https://www.chess.com/game/live/${n}`, pgn: pgn(white, black, time, String(n)), rules: 'chess', end_time: 1_798_000_000 + n })

let calls: string[] = []
const serve = (lists: Record<string, unknown>) => vi.stubGlobal('fetch', async (u: string) => {
  const k = u.replace('https://api.chess.com/pub/player/', '').replace('/games/', ' ')
  calls.push(k)
  const x = lists[k]
  return typeof x === 'string' ? new Response(x) : x === 404 ? new Response('', { status: 404 }) : Response.json({ games: x ?? [] })
})
const paste = (text: string, user = 'bert-8') => importCopied(text, user, false, NOW, async () => { calls.push('warten') })

beforeEach(async () => {
  calls = []
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('Geteilter Link von Chess.com', () => {
  it('liest Nummer und Namen, egal in welcher Sprache', () => {
    expect(sharedLink(DE)).toEqual({ id: '9007', names: ['Anna_08', 'bert-8'] })
    expect(sharedLink('Check out this #chess game: Anna_08 vs bert-8 - https://www.chess.com/live/game/9007?move=3')).toEqual({ id: '9007', names: ['Anna_08', 'bert-8'] })
    expect(sharedLink('https://www.chess.com/analysis/game/live/9007/review')).toEqual({ id: '9007', names: [] })
    expect(sharedLink('https://lichess.org/abcdefgh')).toBeNull()
  })
  it('holt die Partie aus der Liste des Gegners, die eigene bleibt unberührt', async () => {
    serve({ 'anna_08 2026/12': [row(8000, 'x', 'Anna_08'), row(9007, 'Anna_08', 'bert-8')] })
    expect((await paste(DE)).ids).toEqual(['chesscom:9007'])
    expect(calls).toEqual(['anna_08 2026/12'])
    expect(await db.games.get('chesscom:9007')).toMatchObject({ myColor: 'b', white: 'Anna_08', source: 'chesscom', at: 1_798_009_007_000 })
    // Noch einmal eingefügt: schon da, kein neuer Abruf
    expect(await paste(DE)).toMatchObject({ known: 1, ids: ['chesscom:9007'] })
    expect(calls.length).toBe(1)
  })
  it('nimmt nur mit dem Link die eigene Liste und geht für ältere Partien zurück', async () => {
    serve({ 'bert-8 2026/12': [row(9500, 'bert-8', 'x')], 'bert-8 2026/11': [row(9007, 'bert-8', 'Clara')] })
    expect((await paste('https://www.chess.com/game/9007')).ids).toEqual(['chesscom:9007'])
    expect(calls).toEqual(['bert-8 2026/12', 'bert-8 2026/11'])
  })
  it('nimmt sonst die Text-Liste, aber nur, wenn die Partie dort eindeutig ist', async () => {
    const old = row(9001, 'Anna_08', 'bert-8', '09:00:00')
    const text = (...times: string[]) => [...times.map((t) => pgn('Anna_08', 'bert-8', t, 'da0f2dea-03d2')), pgn('Anna_08', 'bert-8', '09:00:00', 'aa-bb')].join('\n\n')
    serve({ 'anna_08 2026/12': [old], 'bert-8 2026/12': [old], 'anna_08 2026/12/pgn': text('12:00:00') })
    expect((await paste(DE)).ids).toEqual(['chesscom:9007'])
    expect(calls).toEqual(['anna_08 2026/12', 'bert-8 2026/12', 'warten', 'anna_08 2026/12/pgn'])
    expect((await db.games.get('chesscom:9007'))!.url).toBe('https://www.chess.com/game/live/9007')
    await db.games.clear()
    serve({ 'anna_08 2026/12': [old], 'bert-8 2026/12': [old], 'anna_08 2026/12/pgn': text('12:00:00', '13:00:00') })
    await expect(paste(DE)).rejects.toThrow('noch nicht heraus')
    expect(await db.games.count()).toBe(0)
  })
  it('findet ältere Partien auch bei Spielern mit Fernpartien, die viel kleinere Nummern haben', async () => {
    const daily = { ...row(870, 'bert-8', 'x'), url: 'https://www.chess.com/game/daily/870' }
    serve({ 'bert-8 2026/12': [daily, row(9500, 'bert-8', 'x')], 'bert-8 2026/11': [row(9007, 'bert-8', 'Clara')] })
    expect((await paste('https://www.chess.com/game/9007')).ids).toEqual(['chesscom:9007'])
  })
  it('sagt klar, was fehlt', async () => {
    serve({ 'anna_08 2026/12': '<html>Fehler</html>' })
    await expect(paste(DE)).rejects.toThrow('nicht vollständig an')
    serve({ 'anna_08 2026/12': 404 })
    await expect(paste('Hallo')).rejects.toThrow('noch keine Partie kopiert')
    await expect(paste('https://lichess.org/abcdefgh')).rejects.toThrow('Diesen Link kennt die App nicht')
    await expect(paste('https://www.chess.com/game/9007', '')).rejects.toThrow('deinen Namen')
    await expect(paste(DE)).rejects.toThrow('noch nicht heraus')
    expect((await paste(pgn('Anna_08', 'bert-8', '12:00:00', '9007'))).added).toBe(1)
  })
})
