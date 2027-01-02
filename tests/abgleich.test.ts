import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyCard } from 'ts-fsrs'
import { exportAll, importAll } from '../src/lib/backup'
import { TrainerDb, type GameRow, type SrsCard } from '../src/lib/db'
import { pack, unpack } from '../src/lib/pack'
import { AccountGone, applyRemote, canonical, deleteGames, forgetDeleted, getLink, hasLocalData, link, localChanges, merge, syncOnce, unlink, wipe, type Remote, type RemoteDoc } from '../src/lib/sync'

/** Konto im Speicher mit denselben Regeln wie das echte */
class Konto implements Remote {
  rev = 0
  docs = new Map<string, { d: string | null; rev: number }>()
  reads = 0
  writes = 0
  beforePush: (() => Promise<void>) | null = null
  head = async () => this.rev
  changes = async (since: number, onPage: (d: RemoteDoc[]) => Promise<void>) => {
    const list = [...this.docs].filter(([, x]) => x.rev > since).sort((a, b) => a[1].rev - b[1].rev).map(([id, x]) => ({ id, d: x.d }))
    this.reads += list.length
    for (let i = 0; i < list.length; i += 3) await onPage(list.slice(i, i + 3))
  }
  push = async (base: number, docs: RemoteDoc[]) => {
    const hook = this.beforePush
    this.beforePush = null
    await hook?.()
    if (base !== this.rev) return null
    this.rev++
    this.writes += docs.length
    for (const x of docs) if (x.purge) this.docs.delete(x.id)
    else this.docs.set(x.id, { d: x.d, rev: this.rev })
    return this.rev
  }
}

let n = 0
let a: TrainerDb, b: TrainerDb, konto: Konto
const T = 1_700_000_000_000
const attempt = (at: number, id = 'p1') => ({ at, puzzleId: id, rating: 500, themes: ['fork'], correct: true, hints: 0, ms: 1000, mode: 'mixed' as const })
const card = (id: string, review?: number): SrsCard => ({ id, kind: 'puzzle', due: T, lastDay: '', createdAt: T, fsrs: { ...createEmptyCard(new Date(T)), ...(review ? { last_review: new Date(review), reps: 1 } : {}) } })
const game = (id: string, state: GameRow['state'] = 'done'): GameRow => ({
  id, source: 'pgn', at: T, addedAt: T, white: 'A', black: 'B', myColor: 'w', result: '1-0', moves: ['e4'], state,
  evals: [{ cp: 1, mate: null, best: 'e2e4', pv: [], alts: [] }], ...(state === 'done' ? { report: { v: 2, accuracy: 80 } as GameRow['report'] } : {}),
})
const settings = async (d: TrainerDb) => (await d.kv.get('settings'))?.value as Record<string, unknown>
const sync = async (...ds: TrainerDb[]) => { for (const d of ds) await syncOnce(d, konto, 'u1') }

beforeEach(async () => {
  a = new TrainerDb(`a${++n}`)
  b = new TrainerDb(`b${n}`)
  konto = new Konto()
  await link(a, 'u1', true)
  await link(b, 'u1', true)
})

describe('Abgleich mit dem Konto', () => {
  it('behält die echte Genauigkeit von Chess.com, auch wenn sie nur ein Gerät kennt', () => {
    const real = { ...game('g'), chesscomAccuracy: { w: 70, b: 60 } }
    for (const [x, y] of [[real, game('g')], [game('g'), real]]) expect(merge('games', x as never, y as never, true)).toMatchObject({ chesscomAccuracy: { w: 70, b: 60 } })
  })
  it('bringt alles auf das zweite Gerät, auch Datumswerte, und sendet danach nichts mehr', async () => {
    await a.attempts.bulkAdd([attempt(T), attempt(T + 5), attempt(T + 5, 'p2')])
    await a.cards.put(card('pz:1', T))
    await a.games.put(game('g1'))
    await a.userLines.put({ id: 'mein/e:1', openingId: 'x', color: 'w', name: 'Ü', moves: [{ san: 'e4' }], createdAt: T, override: false })
    await a.kv.put({ key: 'settings', value: { onboarded: true, minutes: 40, explorerToken: 'geheim', lastBackup: 9 } })
    await sync(a, b)
    expect((await b.attempts.toArray()).map((x) => [x.at, x.puzzleId])).toEqual([[T, 'p1'], [T + 5, 'p1'], [T + 5, 'p2']])
    expect((await b.cards.get('pz:1'))!.fsrs.last_review).toEqual(new Date(T))
    expect(await b.games.get('g1')).toEqual(game('g1'))
    expect(await b.userLines.get('mein/e:1')).toBeTruthy()
    expect(await settings(b)).toEqual({ onboarded: true, minutes: 40 })
    expect(JSON.stringify([...konto.docs])).not.toContain('geheim')
    const w = konto.writes
    await sync(a, b, a, b)
    expect(konto.writes).toBe(w)
    expect(konto.reads).toBe(w) // nur das zweite Gerät hat gelesen, jedes Dokument einmal
  })

  it('führt zwei Geräte zusammen, die beide offline benutzt wurden', async () => {
    await a.cards.bulkPut([card('c1', T), card('c2', T)])
    await a.days.put({ day: '2026-01-01', seconds: 100, planDone: false })
    await sync(a, b)
    await a.attempts.add(attempt(T + 1))
    await b.attempts.add(attempt(T + 2))
    await a.cards.put(card('c1', T + 10))
    await b.cards.put(card('c1', T + 20))
    await b.cards.put(card('c2', T + 5))
    await a.days.put({ day: '2026-01-01', seconds: 300, planDone: false })
    await b.days.put({ day: '2026-01-01', seconds: 200, planDone: true })
    await sync(a, b, a)
    for (const d of [a, b]) {
      expect((await d.attempts.orderBy('at').toArray()).map((x) => x.at)).toEqual([T + 1, T + 2])
      expect((await d.cards.get('c1'))!.fsrs.last_review).toEqual(new Date(T + 20))
      expect((await d.cards.get('c2'))!.fsrs.last_review).toEqual(new Date(T + 5))
      expect(await d.days.get('2026-01-01')).toEqual({ day: '2026-01-01', seconds: 300, planDone: true })
    }
  })

  it('schreibt nicht über ein Gerät, das gerade schneller war', async () => {
    await a.attempts.add(attempt(T))
    await b.attempts.add(attempt(T + 1))
    konto.beforePush = () => sync(b)
    await sync(a, b)
    expect(await a.attempts.count()).toBe(2)
    expect(await b.attempts.count()).toBe(2)
  })

  it('überträgt Löschen, aber nicht gegen eine Änderung auf dem anderen Gerät', async () => {
    await a.games.bulkPut([game('g1'), game('g2')])
    await sync(a, b)
    await a.games.bulkDelete(['g1', 'g2'])
    await b.games.update('g2', { myColor: 'b' })
    await sync(a, b, a)
    for (const d of [a, b]) expect(await d.games.toCollection().primaryKeys()).toEqual(['g2'])
  })

  it('sendet halbe Analysen nicht und lässt eine laufende Rechnung in Ruhe', async () => {
    await a.games.put(game('g1', 'running'))
    await sync(a, b)
    expect(await b.games.get('g1')).toMatchObject({ state: 'pending', evals: [] })
    const w = konto.writes
    await a.games.update('g1', { evals: [...game('x').evals, ...game('x').evals] })
    await sync(a)
    expect(konto.writes).toBe(w)
    await b.games.update('g1', { openingName: 'Neu' })
    await sync(b, a)
    expect(await a.games.get('g1')).toMatchObject({ state: 'running', openingName: 'Neu' })
    expect((await a.games.get('g1'))!.evals).toHaveLength(2)
    await a.games.put(game('g1'))
    await sync(a, b)
    expect(await b.games.get('g1')).toEqual(game('g1'))
  })

  it('Anmelden auf einem Gerät mit eigenem Stand: beides bleibt, das Konto bestimmt die Einstellungen', async () => {
    await a.kv.put({ key: 'settings', value: { onboarded: true, minutes: 60 } })
    await a.openingStates.put({ id: 'o1', unlocked: true, mode: 'kann', at: 5 })
    await a.lineStates.put({ id: 'l1', unlocked: true })
    await sync(a)
    await unlink(b)
    await b.kv.put({ key: 'settings', value: { onboarded: true, minutes: 10, explorerToken: 'x' } })
    await b.attempts.add(attempt(T))
    await b.openingStates.put({ id: 'o1', unlocked: false, mode: 'aus', at: 9 })
    await b.lineStates.put({ id: 'l1', unlocked: false, learnedAt: 7 })
    expect(await hasLocalData(b)).toBe(true)
    await link(b, 'u1', true)
    await sync(b, a)
    expect(await settings(b)).toEqual({ onboarded: true, minutes: 60, explorerToken: 'x' })
    expect(await a.attempts.count()).toBe(1)
    expect(await a.lineStates.get('l1')).toEqual({ id: 'l1', unlocked: true, learnedAt: 7 })
    expect((await a.openingStates.get('o1'))?.mode).toBe('aus') // die spätere Auswahl gilt
  })

  it('leere Geräte und Abmelden löschen nichts im Konto', async () => {
    await a.attempts.add(attempt(T))
    await a.kv.put({ key: 'settings', value: { onboarded: true } })
    await sync(a)
    await b.kv.put({ key: 'settings', value: { onboarded: false } }) // frisch geöffnet
    await sync(b)
    expect(await settings(b)).toEqual({ onboarded: true })
    await wipe(b)
    await expect(syncOnce(b, konto, 'u1')).rejects.toThrow('nicht mehr mit diesem Konto')
    await expect(localChanges(b, 'u1')).rejects.toThrow()
    await expect(applyRemote(b, 'u1', [])).rejects.toThrow()
    expect([...konto.docs.values()].filter((x) => x.d === null)).toHaveLength(0)
    await link(b, 'u1', false)
    await sync(b)
    expect(await b.attempts.count()).toBe(1)
  })

  it('sendet alles neu, wenn das Konto geleert wurde', async () => {
    await a.attempts.add(attempt(T))
    await sync(a)
    konto = new Konto()
    await sync(a)
    expect(konto.docs.size).toBe(1)
    expect(await a.attempts.count()).toBe(1)
  })

  it('Sicherung laden ersetzt auch den Stand im Konto; der Merkzettel steckt nicht in der Datei', async () => {
    await a.attempts.add(attempt(T))
    await sync(a, b)
    const file = await exportAll(a)
    expect(file.tables.sync).toBeUndefined()
    await a.attempts.add(attempt(T + 9))
    await sync(a, b)
    await importAll(JSON.stringify(file), a)
    expect(await getLink(a)).toBeTruthy()
    await sync(a, b)
    expect((await b.attempts.toArray()).map((x) => x.at)).toEqual([T])
  })

  it('merge: gleiche Tageseinheit vereint erledigte Blöcke', () => {
    const s = (done: string[], p: number) => ({ day: 'd', createdAt: 1, done, plan: { blocks: [], progress: { x: p } } })
    expect(merge('sessions', s(['a'], 2), s(['b'], 5), true)).toEqual(s(['b', 'a'], 5))
  })

  it('bündelt Protokolle je Tag, statt jede Zeile einzeln zu speichern', async () => {
    const day = Math.floor(T / 86_400_000) * 86_400_000
    await a.attempts.bulkAdd(Array.from({ length: 30 }, (_, i) => attempt(day + i * 1000, `p${i}`)))
    await a.attempts.add(attempt(day + 86_400_000))
    await sync(a, b)
    expect(konto.docs.size).toBe(2)
    expect(await b.attempts.count()).toBe(31)
    // Beide üben am selben Tag offline weiter
    await a.attempts.add(attempt(day + 90_000, 'x'))
    await b.attempts.add(attempt(day + 91_000, 'y'))
    await sync(a, b, a)
    expect(await a.attempts.count()).toBe(33)
    expect(await b.attempts.count()).toBe(33)
    expect(konto.docs.size).toBe(2)
  })

  it('stellt ein Konto aus der ersten Fassung um: nichts geht verloren, alte Einzeleinträge verschwinden', async () => {
    const old = (id: string, row: object) => konto.docs.set(id, { d: canonical(row), rev: 1 })
    konto.rev = 1
    old(`attempts:${T}~p1`, attempt(T))
    old(`attempts:${T + 5}~p2`, attempt(T + 5, 'p2'))
    old('games:g1', game('g1'))
    // Gerät a war schon mit der alten Fassung verbunden, b kommt neu dazu
    await a.attempts.bulkAdd([attempt(T), attempt(T + 5, 'p2')])
    await a.games.put(game('g1'))
    await a.sync.bulkPut([{ id: '#konto', uid: 'u1', rev: 1 }, { id: `attempts:${T}~p1`, h: 'alt' }, { id: `attempts:${T + 5}~p2`, h: 'alt' }, { id: 'games:g1', h: 'alt' }])
    const w = konto.writes
    await sync(a, b, a)
    expect([...konto.docs.keys()].filter((k) => k.includes('~'))).toEqual([])
    expect(konto.docs.get('games:g1')!.rev).toBeGreaterThan(1) // einmal neu (gepackt) gesendet
    for (const d of [a, b]) {
      expect((await d.attempts.toArray()).map((x) => x.puzzleId).sort()).toEqual(['p1', 'p2'])
      expect(await d.games.count()).toBe(1)
    }
    const after = konto.writes
    expect(after).toBeGreaterThan(w)
    await sync(a, b)
    expect(konto.writes).toBe(after)
  })

  it('ein neues Gerät liest ein Konto aus der ersten Fassung und räumt es auf', async () => {
    konto.rev = 1
    konto.docs.set(`attempts:${T}~p1`, { d: canonical(attempt(T)), rev: 1 })
    await sync(b, a)
    expect([...konto.docs.keys()]).toEqual([`attempts:t${Math.floor(T / 86_400_000)}`])
    expect(await a.attempts.count()).toBe(1)
  })

  it('gelöschte Partien verschwinden samt Übungen überall und hinterlassen nur die Liste', async () => {
    const mi = (g: string, ply: number): SrsCard => ({ ...card(`mi:${g}:${ply}`), kind: 'mistake' })
    await a.games.bulkPut([game('lichess:x'), game('lichess:xy')])
    await a.cards.bulkPut([mi('lichess:x', 3), mi('lichess:x', 12), mi('lichess:xy', 3)])
    await sync(a, b)
    await deleteGames(a, ['lichess:x'])
    await sync(a, b)
    expect([...konto.docs.keys()].sort()).toEqual(['cards:mi:lichess:xy:3', 'games:lichess:xy', 'kv:games:deleted'])
    expect(await b.games.toCollection().primaryKeys()).toEqual(['lichess:xy'])
    expect(await b.cards.toCollection().primaryKeys()).toEqual(['mi:lichess:xy:3'])
    // Doch wieder geladen: kommt auch auf dem anderen Gerät zurück
    await forgetDeleted(b, ['lichess:x'])
    await b.games.put(game('lichess:x'))
    await sync(b, a, b)
    expect(await a.games.count()).toBe(2)
    expect(await b.games.count()).toBe(2)
  })

  const mi = (g: string, ply: number, more: Partial<SrsCard> = {}): SrsCard => ({ ...card(`mi:${g}:${ply}`), kind: 'mistake', mistake: { gameId: g, ply, explanation: ['alt'] } as unknown as SrsCard['mistake'], ...more })
  const games = async (d: TrainerDb) => (await d.games.toCollection().primaryKeys()).sort()
  const cards = async (d: TrainerDb) => (await d.cards.toCollection().primaryKeys()).sort()

  it('gelöschte Partie bleibt weg, auch wenn das andere Gerät sie vorher geändert hat', async () => {
    await a.games.bulkPut([game('lichess:x'), game('lichess:y')])
    await a.cards.put(mi('lichess:x', 3))
    await sync(a, b)
    await deleteGames(a, ['lichess:x'])
    await b.games.update('lichess:x', { reviewedAt: T })
    await b.cards.put(mi('lichess:x', 3, { lastDay: '2023-11-14' }))
    await sync(b, a, b)
    for (const d of [a, b]) expect([await games(d), await cards(d)]).toEqual([['lichess:y'], []])
    expect([...konto.docs.keys()].filter((k) => k.includes('lichess:x'))).toEqual([])
    const writes = konto.writes
    await sync(a, b, a)
    expect(konto.writes).toBe(writes) // danach ist Ruhe
  })

  it('wieder geladene Partie bleibt, auch wenn das andere Gerät gleichzeitig etwas löscht; erneutes Löschen gilt', async () => {
    await a.games.bulkPut([game('lichess:x'), game('lichess:y'), game('lichess:z')])
    await sync(a, b)
    await deleteGames(a, ['lichess:x'], T)
    await sync(a, b)
    await forgetDeleted(a, ['lichess:x'], T + 1)
    await a.games.put(game('lichess:x'))
    await deleteGames(b, ['lichess:y'], T + 2)
    await sync(b, a, b, a)
    for (const d of [a, b]) expect(await games(d)).toEqual(['lichess:x', 'lichess:z'])
    await deleteGames(b, ['lichess:x'], T + 3)
    await deleteGames(a, ['lichess:z'], T + 4)
    await sync(a, b, a)
    for (const d of [a, b]) expect(await games(d)).toEqual([])
  })

  it('weggeworfene Übungen kommen nicht zurück, wenn ein Update sie auf dem anderen Gerät neu beschreibt', async () => {
    const neu = { mistake: { gameId: 'g', ply: 3, explanation: ['neu'] } as unknown as SrsCard['mistake'] }
    for (const order of [[a, b], [b, a]]) {
      await a.cards.bulkPut([mi('g', 3), mi('g', 5)])
      await sync(a, b)
      await a.cards.bulkDelete(['mi:g:3', 'mi:g:5'])
      await b.cards.update('mi:g:3', neu)
      await sync(...order, ...order)
      for (const d of [a, b]) expect(await cards(d)).toEqual([])
    }
    // Hat ein Gerät dieselbe Partie erst jetzt selbst ausgewertet, gilt das Wegwerfen auch. Geübtes bleibt.
    const c = new TrainerDb(`c${n}`)
    await link(c, 'u1', true)
    await c.cards.bulkPut([mi('g', 3), mi('g', 5, { lastDay: '2023-11-14' })])
    await sync(c)
    expect(await cards(c)).toEqual(['mi:g:5'])
  })

  it('dieselbe Partie aus zwei Quellen wird auf beiden Geräten zu einer, Auswertung und Übungen bleiben', async () => {
    const url = 'https://lichess.org/abcdefgh'
    const day = card('mi:pgn:abcdefgh:0', T).fsrs
    await a.games.put({ ...game('pgn:abcdefgh'), url, reviewedAt: T })
    await a.cards.put(mi('pgn:abcdefgh', 0, { fsrs: day, lastDay: '2023-11-14' }))
    await a.games.put(game('pgn:kurz')) // ohne Link kopiert
    await b.games.put({ ...game('lichess:abcdefgh', 'pending'), source: 'lichess', url, white: 'Anna' })
    await b.games.put({ ...game('chesscom:77'), source: 'chesscom', url: 'https://www.chess.com/game/live/77', at: T + 60_000 })
    await sync(a, b, a, b)
    for (const d of [a, b]) {
      expect(await games(d)).toEqual(['chesscom:77', 'lichess:abcdefgh'])
      expect(await d.games.get('lichess:abcdefgh')).toMatchObject({ state: 'done', report: { accuracy: 80 }, reviewedAt: T, white: 'Anna' })
      expect(await cards(d)).toEqual(['mi:lichess:abcdefgh:0'])
      expect(await d.cards.get('mi:lichess:abcdefgh:0')).toMatchObject({ lastDay: '2023-11-14', mistake: { gameId: 'lichess:abcdefgh' } })
    }
    const writes = konto.writes
    await sync(a, b, a)
    expect(konto.writes).toBe(writes)
  })

  it('Einstellungen: Jedes Gerät behält, was dort geändert wurde, kein Name geht verloren', async () => {
    const put = async (d: TrainerDb, x: object) => d.kv.put({ key: 'settings', value: { ...(await settings(d)), ...x } })
    await put(a, { onboarded: true, minutes: 20, sound: true, lichessUser: '', chesscomUser: 'alt' })
    await sync(a, b)
    await put(a, { lichessUser: 'anna', sound: false })
    await put(b, { minutes: 40, chesscomUser: '' })
    await sync(a, b, a)
    for (const d of [a, b]) expect(await settings(d)).toEqual({ onboarded: true, minutes: 40, sound: false, lichessUser: 'anna', chesscomUser: '' })
    // Verbunden mit einer früheren Fassung: Der Inhalt wird nachgetragen, solange er noch stimmt
    await a.sync.update('kv:settings', { v: undefined })
    await sync(a)
    expect((await a.sync.get('kv:settings'))?.v).toMatchObject({ minutes: 40 })
    // Neu dazu: Das Konto bestimmt, aber ein Name, den nur dieses Gerät kennt, bleibt
    const c = new TrainerDb(`c${n}`)
    await link(c, 'u1', true)
    await put(c, { onboarded: true, minutes: 10, lichessUser: 'carl', chesscomUser: 'carla' })
    await sync(c, a)
    for (const d of [a, c]) expect(await settings(d)).toMatchObject({ minutes: 40, lichessUser: 'anna', chesscomUser: 'carla' })
  })

  it('gelöschtes Konto: Das zweite Gerät füllt es nicht wieder auf und behält seinen Stand', async () => {
    await a.games.put(game('g'))
    await sync(a, b)
    konto.rev = 0
    konto.docs.clear()
    const gone = Object.assign(Object.create(konto) as Konto, { exists: async () => false })
    await expect(syncOnce(b, gone, 'u1')).rejects.toBeInstanceOf(AccountGone)
    expect([konto.docs.size, await b.games.count(), (await getLink(b))?.rev]).toEqual([0, 1, expect.any(Number)])
  })

  it('packt und entpackt ohne Verlust, alte Einträge bleiben lesbar', async () => {
    const text = canonical({ rows: Array.from({ length: 200 }, (_, i) => attempt(T + i)), name: 'Ünïcode ♞ „“' })
    const z = await pack(text)
    expect(z.length).toBeLessThan(text.length / 3)
    expect(await unpack(z)).toBe(text)
    expect(await unpack(text)).toBe(text)
    expect(await pack('{"a":1}')).toBe('{"a":1}')
  })
})
