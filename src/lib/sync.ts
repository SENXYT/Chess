import { reviveDates } from './backup'
import { dataTables, type Attempt, type DayRow, type GameRow, type LineState, type OpeningState, type SessionRow, type SrsCard, type SyncRow, type TrainerDb } from './db'
import type { CurrentGame } from './games-store'
import type { Settings } from './settings'

/**
 * Abgleich zwischen Gerät und Konto.
 * - Jeder Datensatz ist im Konto ein eigenes Dokument. Gesendet wird nur, was sich geändert hat.
 * - Geändert heißt: Der Fingerabdruck weicht von dem ab, der beim letzten Abgleich in `db.sync` notiert wurde.
 * - Das Konto zählt bei jedem Schreiben `rev` hoch. Geschrieben wird nur, wenn das Gerät den neuesten Stand kennt.
 * - Haben zwei Geräte denselben Datensatz geändert, werden beide Fassungen sinnvoll zusammengeführt (`merge`).
 */
export interface RemoteDoc { id: string; d: string | null }
export interface Remote {
  /** Letzter Stand im Konto, 0 = leer */
  head(): Promise<number>
  changes(since: number, onPage: (docs: RemoteDoc[]) => Promise<void>): Promise<void>
  /** Schreibt alles oder nichts. null = ein anderes Gerät war schneller. */
  push(base: number, docs: RemoteDoc[]): Promise<number | null>
}

type Row = Record<string, unknown>
type TableName = 'kv' | 'cards' | 'attempts' | 'ratings' | 'games' | 'lineStates' | 'userLines' | 'openingStates' | 'openingResults' | 'days' | 'sessions' | 'endgameResults'

const LOG: Partial<Record<TableName, string>> = { attempts: 'puzzleId', ratings: '', openingResults: 'openingId', endgameResults: 'endgameId' }
const KEY: Partial<Record<TableName, string>> = { kv: 'key', days: 'day', sessions: 'day' }
/** Gehören zum Gerät, nicht zum Konto */
const LOCAL_SETTINGS = ['explorerToken', 'installedAt', 'lastBackup', 'backupSnooze'] as const
const LOCAL_KV = new Set(['analysis:paused'])
const META = '#konto'
const MAX_DOC = 900_000

const omit = (o: Row, keys: readonly string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)))

/** JSON mit sortierten Feldern, damit gleicher Inhalt immer gleich aussieht. */
export function canonical(v: unknown): string {
  return JSON.stringify(v, (_, x: unknown) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x))
}

function hash(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i)
    a = Math.imul(a ^ c, 2654435761)
    b = Math.imul(b ^ c, 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return (b >>> 0).toString(36) + (a >>> 0).toString(36)
}

const keyOf = (t: TableName, r: Row): string => (LOG[t] !== undefined ? `${r.at}~${LOG[t] ? r[LOG[t]!] : ''}` : String(r[KEY[t] ?? 'id']))

/** Was von einem Datensatz ins Konto geht. null = bleibt nur auf dem Gerät. */
function outgoing(t: TableName, r: Row): Row | null {
  if (LOG[t] !== undefined) return omit(r, ['id'])
  if (t === 'kv') {
    if (LOCAL_KV.has(r.key as string)) return null
    return r.key === 'settings' ? { ...r, value: omit(r.value as Row, LOCAL_SETTINGS) } : r
  }
  // Halbfertige Analysen bleiben hier, sonst würde nach jedem Zug alles neu gesendet.
  if (t === 'games' && (r.state !== 'done' || JSON.stringify(r).length > MAX_DOC)) return { ...omit(r, ['report']), state: 'pending', evals: [] }
  return r
}

/** Baut aus den Kontodaten die Zeile für dieses Gerät. */
function incoming(t: TableName, d: Row, local: Row | undefined): Row {
  if (LOG[t] !== undefined) return local ? { ...d, id: local.id } : d
  if (t === 'cards') return reviveDates([d])[0] as Row
  if (t === 'kv' && d.key === 'settings') {
    const own = (local?.value ?? {}) as Row
    return { ...d, value: { ...(d.value as Row), ...Object.fromEntries(LOCAL_SETTINGS.filter((k) => k in own).map((k) => [k, own[k]])) } }
  }
  if (t === 'games' && d.state !== 'done' && local) return { ...d, evals: local.evals, state: local.state === 'running' ? 'running' : 'pending' }
  return d
}

function fingerprint(t: TableName, out: Row): string {
  // Die Bewertungen einer Partie sind groß und ändern sich nach dem Fertigrechnen nicht mehr; ihr Ergebnis steckt im Bericht.
  return hash(canonical(t === 'games' ? { ...out, evals: (out.evals as unknown[]).length } : out))
}

/** Beide Seiten haben geändert. `known`: Das Gerät war schon verbunden, seine Änderung ist also neuer als der letzte Abgleich. */
export function merge(t: TableName, mine: Row, theirs: Row, known: boolean): Row {
  const fallback = known ? mine : theirs
  switch (t) {
    case 'cards': {
      const at = (c: Row) => { const f = (c as unknown as SrsCard).fsrs; return f.last_review ? new Date(f.last_review).getTime() : 0 }
      return at(mine) === at(theirs) ? fallback : at(mine) > at(theirs) ? mine : theirs
    }
    case 'games': {
      const [a, b] = [mine, theirs] as unknown as [GameRow, GameRow]
      if (a.myColor !== b.myColor) return fallback
      const score = (g: GameRow) => (g.state === 'done' ? 1 + (g.report?.v ?? 0) : 0)
      return score(a) === score(b) ? fallback : score(a) > score(b) ? mine : theirs
    }
    case 'days': {
      const [a, b] = [mine, theirs] as unknown as [DayRow, DayRow]
      return { ...a, seconds: Math.max(a.seconds, b.seconds), planDone: a.planDone || b.planDone }
    }
    case 'sessions': {
      const [a, b] = [mine, theirs] as unknown as [SessionRow, SessionRow]
      if (a.createdAt !== b.createdAt) return a.done.length === b.done.length ? fallback : a.done.length > b.done.length ? mine : theirs
      const [p, q] = [a.plan, b.plan] as [{ progress?: Record<string, number> }, { progress?: Record<string, number> }]
      const progress: Record<string, number> = { ...q.progress }
      for (const [k, n] of Object.entries(p.progress ?? {})) progress[k] = Math.max(n, progress[k] ?? 0)
      return { ...a, done: [...new Set([...b.done, ...a.done])], plan: { ...p, progress } }
    }
    case 'lineStates': {
      const [a, b] = [mine, theirs] as unknown as [LineState, LineState]
      const learned = [a.learnedAt, b.learnedAt].filter((x) => x !== undefined)
      return { ...a, unlocked: a.unlocked || b.unlocked, ...(learned.length ? { learnedAt: Math.min(...learned) } : {}) }
    }
    case 'openingStates':
      return { ...mine, unlocked: (mine as unknown as OpeningState).unlocked || (theirs as unknown as OpeningState).unlocked }
    case 'kv': {
      const key = mine.key as string
      if (key === 'settings') {
        const [a, b] = [mine.value, theirs.value] as [Settings, Settings]
        return a.onboarded === b.onboarded ? fallback : a.onboarded ? mine : theirs
      }
      if (key.startsWith('felder:')) {
        const [a, b] = [mine.value, theirs.value] as { hits: number; ms: number }[] as [{ hits: number; ms: number }, { hits: number; ms: number }]
        return a.hits > b.hits || (a.hits === b.hits && a.ms <= b.ms) ? mine : theirs
      }
      if (key === 'game:current') {
        const [a, b] = [mine.value, theirs.value] as [CurrentGame, CurrentGame]
        if (a.startedAt !== b.startedAt) return a.startedAt > b.startedAt ? mine : theirs
        return a.moves.length === b.moves.length ? fallback : a.moves.length > b.moves.length ? mine : theirs
      }
      return fallback
    }
    default:
      return fallback
  }
}

const rid = (t: string, key: string) => `${t}:${key}`
const split = (id: string): [string, string] => [id.slice(0, id.indexOf(':')), id.slice(id.indexOf(':') + 1)]

async function find(d: TrainerDb, t: TableName, key: string): Promise<Row | undefined> {
  if (LOG[t] === undefined) return (await d.table(t).get(key)) as Row | undefined
  return (await d.table(t).where('at').equals(Number(key.slice(0, key.indexOf('~')))).filter((r: Attempt) => keyOf(t, r as unknown as Row) === key).first()) as Row | undefined
}

// ---- Verknüpfung Gerät ↔ Konto ----
export interface Link { uid: string; rev: number }
export async function getLink(d: TrainerDb): Promise<Link | null> {
  const m = await d.sync.get(META)
  return m?.uid ? { uid: m.uid, rev: m.rev ?? 0 } : null
}
/** Verbindet das Gerät neu mit einem Konto. `keepLocal`: vorhandene Daten einbringen, sonst zuerst löschen. */
export async function link(d: TrainerDb, uid: string, keepLocal: boolean): Promise<void> {
  await d.transaction('rw', d.tables, async () => {
    if (!keepLocal) await wipe(d)
    await d.sync.clear()
    await d.sync.put({ id: META, uid, rev: 0 })
  })
}
export const unlink = (d: TrainerDb) => d.sync.clear()
/** Entfernt alles von diesem Gerät. In derselben Transaktion endet die Verknüpfung, sonst sähe das Leeren wie „gelöscht“ aus. */
export async function wipe(d: TrainerDb): Promise<void> {
  await d.transaction('rw', d.tables, async () => {
    for (const t of d.tables) await t.clear()
  })
}
/** Gibt es hier etwas, das verloren gehen könnte? */
export async function hasLocalData(d: TrainerDb): Promise<boolean> {
  for (const t of dataTables(d)) if (t.name !== 'kv' && (await t.count()) > 0) return true
  return false
}

export class LinkChanged extends Error {}
async function requireLink(d: TrainerDb, uid: string): Promise<Link> {
  const l = await getLink(d)
  if (l?.uid !== uid) throw new LinkChanged('Das Gerät ist nicht mehr mit diesem Konto verbunden.')
  return l
}

interface Change { doc: RemoteDoc; h: string | null }

/** Findet alles, was seit dem letzten Abgleich hier neu, anders oder gelöscht ist. */
export async function localChanges(d: TrainerDb, uid: string, only?: Iterable<string>): Promise<Change[]> {
  const names = only ? new Set(only) : null
  const tables = dataTables(d).filter((t) => !names || names.has(t.name))
  if (!tables.length) return []
  return d.transaction('r', [...tables, d.sync], async () => {
    await requireLink(d, uid)
    const out: Change[] = []
    for (const table of tables) {
      const t = table.name as TableName
      const known = new Map((await d.sync.where('id').startsWith(`${t}:`).toArray()).map((s) => [s.id, s.h]))
      for (const r of (await table.toArray()) as Row[]) {
        const o = outgoing(t, r)
        if (!o) continue
        const id = rid(t, keyOf(t, r))
        const h = fingerprint(t, o)
        if (known.get(id) !== h) out.push({ doc: { id, d: canonical(o) }, h })
        known.delete(id)
      }
      for (const id of known.keys()) out.push({ doc: { id, d: null }, h: null })
    }
    return out
  })
}

/** Übernimmt Änderungen aus dem Konto. */
export async function applyRemote(d: TrainerDb, uid: string, docs: RemoteDoc[]): Promise<void> {
  await d.transaction('rw', d.tables, async () => {
    await requireLink(d, uid)
    for (const doc of docs) {
      const [name, key] = split(doc.id)
      if (!dataTables(d).some((t) => t.name === name)) continue // aus einer neueren App-Version
      const t = name as TableName
      const local = await find(d, t, key)
      const mine = local ? (JSON.parse(canonical(outgoing(t, local))) as Row) : null
      const mineH = mine && fingerprint(t, mine)
      const base = (await d.sync.get(doc.id))?.h
      if (doc.d === null) {
        // Gelöscht wird nur, was hier unverändert ist.
        if (local && base === mineH) await d.table(t).delete(LOG[t] !== undefined ? (local.id as number) : key)
        await d.sync.delete(doc.id)
        continue
      }
      const theirs = JSON.parse(doc.d) as Row
      const h = fingerprint(t, theirs)
      const save = (r: Row) => d.table(t).put(incoming(t, r, local))
      const remember = () => d.sync.put({ id: doc.id, h } satisfies SyncRow)
      if (!mine) {
        if (base === h) continue // hier gelöscht, dort unverändert: Löschen wird noch gesendet
        await save(theirs)
      } else if (mineH !== h) {
        if (base === h) continue // nur hier geändert, wird noch gesendet
        await save(base === mineH ? theirs : merge(t, mine, theirs, base !== undefined))
      }
      await remember()
    }
  })
}

function* batches(changes: Change[]): Generator<Change[]> {
  let cur: Change[] = []
  let size = 0
  for (const c of changes) {
    const n = c.doc.d?.length ?? 0
    if (cur.length && (cur.length >= 400 || size + n > 3_000_000)) {
      yield cur
      cur = []
      size = 0
    }
    cur.push(c)
    size += n
  }
  if (cur.length) yield cur
}

/** Holt, was im Konto neu ist, und sendet, was hier neu ist. */
export async function syncOnce(d: TrainerDb, remote: Remote, uid: string): Promise<{ pulled: number; pushed: number }> {
  let pulled = 0, pushed = 0
  const setRev = (rev: number) => d.transaction('rw', d.sync, async () => {
    await requireLink(d, uid)
    await d.sync.put({ id: META, uid, rev })
  })
  for (let round = 0; round < 8; round++) {
    let { rev } = await requireLink(d, uid)
    const head = await remote.head()
    if (head < rev) {
      // Das Konto wurde geleert: alles noch einmal senden
      await link(d, uid, true)
      rev = 0
    }
    if (head > rev) {
      await remote.changes(rev, async (docs) => {
        pulled += docs.length
        await applyRemote(d, uid, docs)
      })
      await setRev(head)
      rev = head
    }
    let beaten = false
    for (const batch of batches(await localChanges(d, uid))) {
      const next = await remote.push(rev, batch.map((c) => c.doc))
      if (next === null) {
        beaten = true
        break
      }
      rev = next
      pushed += batch.length
      await d.transaction('rw', d.sync, async () => {
        await requireLink(d, uid)
        for (const c of batch) await (c.h ? d.sync.put({ id: c.doc.id, h: c.h }) : d.sync.delete(c.doc.id))
        await d.sync.put({ id: META, uid, rev: next })
      })
    }
    if (!beaten) return { pulled, pushed }
  }
  throw new Error('Ein anderes Gerät speichert gerade. Der Abgleich wird gleich wiederholt.')
}
