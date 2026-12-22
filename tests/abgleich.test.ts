import { beforeEach, describe, expect, it } from 'vitest'
import { createEmptyCard } from 'ts-fsrs'
import { exportAll, importAll } from '../src/lib/backup'
import { TrainerDb, type GameRow, type SrsCard } from '../src/lib/db'
import { applyRemote, getLink, hasLocalData, link, localChanges, merge, syncOnce, unlink, wipe, type Remote, type RemoteDoc } from '../src/lib/sync'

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
    for (const x of docs) this.docs.set(x.id, { d: x.d, rev: this.rev })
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
    await a.lineStates.put({ id: 'l1', unlocked: true })
    await sync(a)
    await unlink(b)
    await b.kv.put({ key: 'settings', value: { onboarded: true, minutes: 10, explorerToken: 'x' } })
    await b.attempts.add(attempt(T))
    await b.lineStates.put({ id: 'l1', unlocked: false, learnedAt: 7 })
    expect(await hasLocalData(b)).toBe(true)
    await link(b, 'u1', true)
    await sync(b, a)
    expect(await settings(b)).toEqual({ onboarded: true, minutes: 60, explorerToken: 'x' })
    expect(await a.attempts.count()).toBe(1)
    expect(await a.lineStates.get('l1')).toEqual({ id: 'l1', unlocked: true, learnedAt: 7 })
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
})
