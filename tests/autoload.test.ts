import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AUTOLOAD_KEY, checkedText, checkGames, cleanName, nextCheck, type Checked } from '../src/lib/autoload'
import { db } from '../src/lib/db'
import { importPgnText, monthsBack } from '../src/lib/import'
import { saveSettings } from '../src/lib/settings'
import { deleteGames, link, localChanges } from '../src/lib/sync'

const pgn = (site: string, date: string, time = '10:00:00') => `[Site "${site}"]\n[White "Anna"]\n[Black "Bert"]\n[Result "1-0"]\n[UTCDate "${date}"]\n[UTCTime "${time}"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`
const A = pgn('https://lichess.org/aaaaaaaa', '2026.12.20')
const B = pgn('https://lichess.org/bbbbbbbb', '2026.12.27')
const checked = async () => (await db.kv.get(AUTOLOAD_KEY))?.value as { lichess?: Checked; chesscom?: Checked } | undefined

let calls: string[] = []
const answer = (f: (url: string) => Response) => vi.stubGlobal('fetch', async (url: string) => {
  if (!url.startsWith('https://')) return new Response('', { status: 404 })
  calls.push(url)
  return f(url)
})
beforeEach(async () => {
  // Feste Uhr: Welche Monate Chess.com gefragt wird, hängt vom heutigen Datum ab
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse('2026-12-28T12:00:00Z') })
  calls = []
  await Promise.all(db.tables.map((t) => t.clear()))
  await saveSettings({ onboarded: true, autoAnalyse: false })
})
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

describe('Namen', () => {
  it('nimmt auch @Name und die Adresse der Profilseite', () => {
    expect(cleanName('  Bert ')).toBe('Bert')
    expect(cleanName('@Bert')).toBe('Bert')
    expect(cleanName('https://lichess.org/@/Bert/all')).toBe('Bert')
    expect(cleanName('https://www.chess.com/member/bert?ref=1')).toBe('bert')
    expect(cleanName('chess.com/de/member/bert/')).toBe('bert')
    expect(cleanName('')).toBe('')
  })
})

describe('Automatisch laden', () => {
  it('fragt ohne Namen nirgends nach', async () => {
    answer(() => new Response(A))
    await checkGames(true)
    expect(calls).toEqual([])
  })

  it('Lichess: erst die letzten 20, danach nur Neues, nichts doppelt', async () => {
    await saveSettings({ lichessUser: 'bert' })
    answer(() => new Response(A))
    await checkGames()
    expect(new URL(calls[0]!).searchParams.get('max')).toBe('20')
    expect(new URL(calls[0]!).searchParams.has('since')).toBe(false)
    expect((await checked())?.lichess).toMatchObject({ user: 'bert', added: 1 })
    // Gleich noch einmal: zu früh
    await checkGames()
    expect(calls).toHaveLength(1)
    answer(() => new Response(`${B}\n\n${A}`))
    await checkGames(true)
    expect(Number(new URL(calls[1]!).searchParams.get('since'))).toBe(Date.parse('2026-12-18T10:00:00Z'))
    expect((await checked())?.lichess?.added).toBe(1)
    expect(await db.games.count()).toBe(2)
  })

  it('Gelöschte Partien kommen nicht zurück, Partien aus einer PGN-Datei nicht doppelt', async () => {
    await saveSettings({ lichessUser: 'bert' })
    answer(() => new Response(`${B}\n\n${A}`))
    await importPgnText(B, 'bert', false)
    await checkGames(true)
    expect(await db.games.toCollection().primaryKeys()).toEqual(['lichess:aaaaaaaa', 'pgn:bbbbbbbb'])
    await deleteGames(db, ['lichess:aaaaaaaa', 'pgn:bbbbbbbb'])
    await checkGames(true)
    expect(await db.games.count()).toBe(0)
  })

  it('Chess.com: hört auf, sobald die Partien alt genug sind', async () => {
    await saveSettings({ chesscomUser: 'Bert' })
    const at = (d: string) => Date.parse(`${d}T12:00:00Z`) / 1000
    const link = (n: number) => pgn('Chess.com', '2026.12.01').replace('[White', `[Link "https://www.chess.com/game/live/${n}"]\n[White`)
    const months: Record<string, unknown[]> = {
      '2026/11': [{ pgn: link(1), rules: 'chess', end_time: at('2026-11-10') }],
      '2026/12': [{ pgn: link(2), rules: 'chess', end_time: at('2026-12-05') }, { pgn: link(3), rules: 'chess960', end_time: at('2026-12-06') }],
    }
    const base = 'https://api.chess.com/pub/player/bert/games'
    answer((url) => Response.json(url.endsWith('archives') ? { archives: Object.keys(months).map((m) => `${base}/${m}`) } : { games: months[url.slice(base.length + 1)] }))
    await checkGames()
    expect(await db.games.count()).toBe(2)
    calls = []
    months['2026/12']!.push({ pgn: link(4), rules: 'chess', end_time: at('2026-12-20') })
    await checkGames(true)
    expect((await checked())?.chesscom?.added).toBe(1)
    // Nur die Monate seit der letzten Partie (5. Dezember, zwei Tage Überlappung), ohne den Umweg über die Übersicht
    expect(calls.at(-1)).toBe(`${base}/2026/12`)
    expect(calls).not.toContain(`${base}/archives`)
    expect(calls).not.toContain(`${base}/2026/11`)
    expect(await db.games.count()).toBe(3)
  })

  it('Eine kopierte Partie kommt später nicht doppelt an, auch ohne Link', async () => {
    await saveSettings({ chesscomUser: 'Bert' })
    const plain = pgn('Chess.com', '2026.12.20'), other = pgn('Chess.com', '2026.12.21').replace('Qxf7#', 'Qxe5+')
    const withLink = (p: string, n: number) => p.replace('[White', `[Link "https://www.chess.com/game/live/${n}"]\n[White`)
    const first = await importPgnText(plain, 'Bert', false)
    const second = await importPgnText(withLink(other, 8), 'Bert', false)
    expect([first.added, second.added, second.ids]).toEqual([1, 1, ['pgn:8']])
    const end = (d: string) => Date.parse(`${d}T10:20:00Z`) / 1000
    answer((url) => Response.json({ games: url.endsWith('/2026/12') ? [{ pgn: withLink(plain, 7), rules: 'chess', end_time: end('2026-12-20') }, { pgn: withLink(other, 8), rules: 'chess', end_time: end('2026-12-21') }] : [], archives: [] }))
    await checkGames(true)
    expect((await checked())?.chesscom).toMatchObject({ added: 0 })
    expect(await db.games.count()).toBe(2)
    // Und umgekehrt: schon geladen, dann noch einmal eingefügt
    await db.games.clear()
    await checkGames(true)
    expect((await importPgnText(plain, 'Bert', false)).ids).toEqual(['chesscom:7'])
    expect(await db.games.count()).toBe(2)
  })

  it('schaut nach der Rückkehr oft nach, später seltener', () => {
    expect(nextCheck(0)).toBe(30_000)
    expect(nextCheck(60 * 60_000)).toBe(300_000)
    expect(monthsBack(Date.parse('2026-12-31T23:00:00Z'), Date.parse('2027-01-01T01:00:00Z'))).toEqual(['2027/01', '2026/12'])
  })

  it('Ein falscher Name wird gemeldet und hält die andere Seite nicht auf', async () => {
    await saveSettings({ lichessUser: 'gibtsnicht', chesscomUser: 'bert' })
    answer((url) => (url.includes('lichess') ? new Response('', { status: 404 }) : Response.json({ archives: [], games: [] })))
    await checkGames()
    const c = await checked()
    expect(c?.lichess?.error).toBe('Diesen Benutzernamen gibt es bei Lichess nicht.')
    expect(c?.chesscom).toMatchObject({ added: 0 })
    expect(c?.chesscom?.error).toBeUndefined()
  })

  it('Das Ergebnis der Prüfung bleibt auf dem Gerät, der Name geht ins Konto', async () => {
    await saveSettings({ lichessUser: 'bert' })
    await db.kv.put({ key: AUTOLOAD_KEY, value: {} })
    await link(db, 'u', true)
    const ids = (await localChanges(db, 'u', ['kv'])).map((c) => c.doc.id)
    expect(ids).toContain('kv:settings')
    expect(ids).not.toContain(`kv:${AUTOLOAD_KEY}`)
  })

  it('sagt in Worten, was herauskam', () => {
    const at = new Date(2026, 11, 28, 14, 5).getTime()
    expect(checkedText({ user: 'bert', at, added: 1 }, at)).toBe('Zuletzt geprüft um 14:05 Uhr: 1 neue Partie.')
    expect(checkedText({ user: 'bert', at, added: 0 }, at + 86_400_000)).toBe('Zuletzt geprüft am 28. Dezember um 14:05 Uhr: keine neuen Partien.')
  })
})

describe('Genauigkeit von Chess.com', () => {
  const link = (n: number, d: string) => pgn('Chess.com', d).replace('[White', `[Link "https://www.chess.com/game/live/${n}"]\n[White`)
  const sec = (d: string) => Date.parse(`${d}T12:00:00Z`) / 1000
  const row = (n: number, d: string, acc?: [number, number]) => ({ url: `https://www.chess.com/game/live/${n}`, pgn: link(n, d.replace(/-/g, '.')), rules: 'chess', end_time: sec(d), ...(acc ? { accuracies: { white: acc[0], black: acc[1] } } : {}) })

  it('kommt mit der Partie, wird später nachgetragen und einmal auch für alte Partien', async () => {
    await saveSettings({ chesscomUser: 'Bert' })
    const months: Record<string, unknown[]> = { '2026/08': [row(1, '2026-08-03')], '2026/12': [row(2, '2026-12-05', [71.2, 64.8]), row(3, '2026-12-20')] }
    const base = 'https://api.chess.com/pub/player/bert/games'
    answer((url) => Response.json(url.endsWith('archives') ? { archives: Object.keys(months).map((m) => `${base}/${m}`) } : { games: months[url.slice(base.length + 1)] ?? [] }))
    const acc = async (n: number) => (await db.games.get(`chesscom:${n}`))?.chesscomAccuracy
    await checkGames()
    expect([await acc(1), await acc(2), await acc(3)]).toEqual([undefined, { w: 71.2, b: 64.8 }, undefined])
    // Danach dort ausgewertet: die neue Partie und eine, die weiter zurückliegt
    months['2026/12'] = [row(2, '2026-12-05', [71.2, 64.8]), row(3, '2026-12-20', [80, 90.5])]
    months['2026/08'] = [row(1, '2026-08-03', [55, 66])]
    await checkGames(true)
    expect([await acc(1), await acc(3)]).toEqual([undefined, { w: 80, b: 90.5 }])
    // Wer die App schon länger nutzt, bekommt die alten Werte einmal nachgetragen
    await db.kv.delete(AUTOLOAD_KEY)
    await checkGames(true)
    expect(await acc(1)).toEqual({ w: 55, b: 66 })
    calls = []
    await checkGames(true)
    expect(calls).toEqual([`${base}/2026/12`])
  })
})
