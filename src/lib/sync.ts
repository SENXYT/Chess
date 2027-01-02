import { reviveDates } from './backup'
import { dataTables, type DayRow, type GameRow, type LineState, type OpeningState, type SessionRow, type SrsCard, type SyncRow, type TrainerDb } from './db'
import { mergeDoubles } from './doppelt'
import type { CurrentGame } from './games-store'
import type { Settings } from './settings'

/**
 * Abgleich zwischen Gerät und Konto.
 * - Jeder Datensatz ist im Konto ein eigenes Dokument. Gesendet wird nur, was sich geändert hat.
 * - Protokolle (gelöste Aufgaben, Wertungen …) haben sehr viele kleine Zeilen. Sie liegen gebündelt in einem Dokument je Tag,
 *   sonst kostet die Verwaltung im Konto mehr Platz als der Inhalt.
 * - Geändert heißt: Der Fingerabdruck weicht von dem ab, der beim letzten Abgleich in `db.sync` notiert wurde.
 * - Das Konto zählt bei jedem Schreiben `rev` hoch. Geschrieben wird nur, wenn das Gerät den neuesten Stand kennt.
 * - Haben zwei Geräte denselben Datensatz geändert, werden beide Fassungen sinnvoll zusammengeführt (`merge`).
 */
export interface RemoteDoc {
  id: string
  d: string | null
  /** ganz entfernen, ohne Vermerk „gelöscht“ – nur wenn andere Geräte es anders erfahren */
  purge?: boolean
}
export interface Remote {
  /** Letzter Stand im Konto, 0 = leer */
  head(): Promise<number>
  changes(since: number, onPage: (docs: RemoteDoc[]) => Promise<void>): Promise<void>
  /** Schreibt alles oder nichts. null = ein anderes Gerät war schneller. */
  push(base: number, docs: RemoteDoc[]): Promise<number | null>
  /** Gibt es das Konto noch? Gefragt wird nur, wenn es plötzlich leer ist. */
  exists?(): Promise<boolean>
}

type Row = Record<string, unknown>
type TableName = 'kv' | 'cards' | 'attempts' | 'ratings' | 'games' | 'lineStates' | 'userLines' | 'openingStates' | 'openingResults' | 'days' | 'sessions' | 'endgameResults'

const LOG: Partial<Record<TableName, string>> = { attempts: 'puzzleId', ratings: '', openingResults: 'openingId', endgameResults: 'endgameId' }
const KEY: Partial<Record<TableName, string>> = { kv: 'key', days: 'day', sessions: 'day' }
/** Gehören zum Gerät, nicht zum Konto */
const LOCAL_SETTINGS = ['explorerToken', 'installedAt', 'lastBackup', 'backupSnooze'] as const
const LOCAL_KV = new Set(['analysis:paused', 'partien:automatisch'])
const META = '#konto'
const MAX_DOC = 900_000
/** 2 = gepackt und Protokolle je Tag gebündelt */
const FORMAT = 2
export const DELETED_GAMES = 'games:deleted'
/** Gelöschte Partien, die man doch wieder geladen hat: wann (+), oder wann danach erneut gelöscht (−). Gilt vor der Liste. */
const RESTORED_GAMES = 'games:zurueck'
const SETTINGS = 'kv:settings'
const DAY = 86_400_000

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

/** Beide Seiten haben geändert. `known`: Das Gerät war schon verbunden, seine Änderung ist also neuer als der letzte Abgleich. `base`: Einstellungen beim letzten Abgleich. */
export function merge(t: TableName, mine: Row, theirs: Row, known: boolean, base?: Row): Row {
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
      const row = score(a) === score(b) ? fallback : score(a) > score(b) ? mine : theirs
      const seen = Math.max(a.reviewedAt ?? 0, b.reviewedAt ?? 0)
      const real = a.chesscomAccuracy ?? b.chesscomAccuracy
      return { ...row, ...(seen ? { reviewedAt: seen } : {}), ...(real ? { chesscomAccuracy: real } : {}) }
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
      return { ...a, unlocked: a.unlocked || b.unlocked, ...(learned.length ? { learnedAt: Math.min(...learned) } : {}), ...(a.knownAt || b.knownAt ? { knownAt: Math.max(a.knownAt ?? 0, b.knownAt ?? 0) } : {}) }
    }
    case 'openingStates': {
      const [a, b] = [mine, theirs] as unknown as [OpeningState, OpeningState]
      // Die spätere Auswahl gilt. Ohne Auswahl (frühere Fassung) bleibt frei, was auf einem Gerät frei war.
      if (a.at || b.at) return (a.at ?? 0) === (b.at ?? 0) ? fallback : (a.at ?? 0) > (b.at ?? 0) ? mine : theirs
      return { ...mine, unlocked: a.unlocked || b.unlocked }
    }
    case 'kv': {
      const key = mine.key as string
      if (key === 'settings') {
        const [a, b] = [mine.value, theirs.value] as [Settings, Settings]
        // Jede Einstellung für sich: Was hier geändert wurde, gilt. Alles andere kommt aus dem Konto.
        if (base) return { ...mine, value: { ...b, ...Object.fromEntries(Object.entries(a).filter(([k, v]) => canonical(v) !== canonical(base[k]))) } }
        const row = a.onboarded === b.onboarded ? fallback : a.onboarded ? mine : theirs
        const names = Object.fromEntries((['lichessUser', 'chesscomUser'] as const).flatMap((k) => (a[k] || b[k] ? [[k, (row.value as Settings)[k] || a[k] || b[k]]] : [])))
        return { ...row, value: { ...(row.value as Row), ...names } }
      }
      if (key === RESTORED_GAMES) {
        const all: Record<string, number> = { ...(theirs.value as Record<string, number>) }
        for (const [id, at] of Object.entries(mine.value as Record<string, number>)) if (Math.abs(at) > Math.abs(all[id] ?? 0)) all[id] = at
        return { ...mine, value: all }
      }
      if (key === DELETED_GAMES) return { ...mine, value: [...new Set([...(theirs.value as string[]), ...(mine.value as string[])])] }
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

// ---- Protokolle: ein Dokument je Tag, id z. B. „attempts:t20079“ ----
const isLog = (t: TableName) => LOG[t] !== undefined
const bundleKey = (at: number) => `t${Math.floor(at / DAY)}`
/** Frühere Fassung: jede Zeile einzeln, id mit „~“ */
const isOldLog = (t: TableName, key: string) => isLog(t) && key.includes('~')

function bundle(t: TableName, rows: Row[]): Row {
  const m = new Map(rows.map((r) => [keyOf(t, r), omit(r, ['id'])]))
  return { rows: [...m].sort(([a], [b]) => (a < b ? -1 : 1)).map(([, r]) => r) }
}
const bundleRows = (d: TrainerDb, t: TableName, key: string) => {
  const day = Number(key.slice(1)) * DAY
  return d.table(t).where('at').between(day, day + DAY, true, false).toArray() as Promise<Row[]>
}

/** Übernimmt ein Tagesbündel. Gibt den Fingerabdruck zurück, der zu merken ist. */
async function applyBundle(d: TrainerDb, t: TableName, key: string, theirs: Row[], base: string | undefined): Promise<string> {
  const local = await bundleRows(d, t, key)
  const have = new Set(local.map((r) => keyOf(t, r)))
  const want = new Set(theirs.map((r) => keyOf(t, r)))
  const h = fingerprint(t, bundle(t, theirs))
  const mineH = local.length ? fingerprint(t, bundle(t, local)) : undefined
  if (base === h && mineH !== h) return h // nur hier geändert, wird noch gesendet
  await d.table(t).bulkAdd(theirs.filter((r) => !have.has(keyOf(t, r))))
  // Entfernt wird nur, wenn hier seit dem letzten Abgleich nichts passiert ist.
  if (base !== undefined && base === mineH) await d.table(t).bulkDelete(local.filter((r) => !want.has(keyOf(t, r))).map((r) => r.id as number))
  return h
}

/** Alle Datensätze einer Tabelle, wie sie im Konto stehen sollen */
function units(t: TableName, rows: Row[]): Map<string, Row> {
  const out = new Map<string, Row>()
  if (isLog(t)) {
    const days = new Map<string, Row[]>()
    for (const r of rows) {
      const k = bundleKey(r.at as number)
      days.set(k, [...(days.get(k) ?? []), r])
    }
    for (const [k, list] of days) out.set(rid(t, k), bundle(t, list))
    return out
  }
  for (const r of rows) {
    const o = outgoing(t, r)
    if (o) out.set(rid(t, keyOf(t, r)), o)
  }
  return out
}

// ---- Gelöschte Partien ----
// Eine gemeinsame Liste ersetzt einen Löschvermerk je Partie und Übung. Sie verhindert auch, dass Gelöschtes beim nächsten Laden zurückkommt.
export async function deletedGames(d: TrainerDb): Promise<Set<string>> {
  const back = await restoredGames(d)
  return new Set((((await d.kv.get(DELETED_GAMES))?.value as string[] | undefined) ?? []).filter((id) => !(back[id]! > 0)))
}
const restoredGames = async (d: TrainerDb) => ((await d.kv.get(RESTORED_GAMES))?.value as Record<string, number> | undefined) ?? {}
/** Gehört dieser Datensatz zu einer gelöschten Partie? */
function ofDeleted(id: string, gone: Set<string>): boolean {
  if (id.startsWith('games:')) return gone.has(id.slice(6))
  return id.startsWith('cards:mi:') && gone.has(id.slice(9, id.lastIndexOf(':')))
}
async function dropGames(d: TrainerDb, gone: Set<string>): Promise<void> {
  const games = (await d.games.toCollection().primaryKeys()).filter((id) => gone.has(id))
  const cards = (await d.cards.where('id').startsWith('mi:').primaryKeys()).filter((id) => ofDeleted(`cards:${id}`, gone))
  await d.games.bulkDelete(games)
  await d.cards.bulkDelete(cards)
}
/**
 * Nach dem Holen, wenn alles da ist: Gelöschte Partien bleiben weg, auch wenn ein anderes Gerät sie inzwischen geändert hat,
 * und doppelte werden zu einer. Der Merkzettel bleibt stehen, so wird auch im Konto aufgeräumt.
 */
async function tidy(d: TrainerDb, uid: string): Promise<void> {
  await d.transaction('rw', d.games, d.cards, d.kv, d.sync, async () => {
    await requireLink(d, uid)
    await dropGames(d, await deletedGames(d))
    await mergeDoubles(d)
  })
}
export async function deleteGames(d: TrainerDb, ids: string[], now = Date.now()): Promise<void> {
  await d.transaction('rw', d.games, d.cards, d.kv, async () => {
    await dropGames(d, new Set(ids))
    await d.kv.put({ key: DELETED_GAMES, value: [...new Set([...(await deletedGames(d)), ...ids])].slice(-5000) })
    const back = await restoredGames(d)
    const again = ids.filter((id) => id in back)
    if (again.length) await d.kv.put({ key: RESTORED_GAMES, value: { ...back, ...Object.fromEntries(again.map((id) => [id, -now])) } })
  })
}
/** Gelöschte Partien dürfen wieder geladen werden, auf allen Geräten. */
export async function forgetDeleted(d: TrainerDb, ids: string[], now = Date.now()): Promise<void> {
  await d.transaction('rw', d.kv, async () => {
    const list = await deletedGames(d)
    ids.forEach((x) => list.delete(x))
    await d.kv.put({ key: DELETED_GAMES, value: [...list] })
    await d.kv.put({ key: RESTORED_GAMES, value: { ...(await restoredGames(d)), ...Object.fromEntries(ids.map((id) => [id, now])) } })
  })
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
    await d.sync.put({ id: META, uid, rev: 0, fmt: FORMAT })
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
/** Das Konto wurde auf einem anderen Gerät gelöscht. */
export class AccountGone extends Error {}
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
  return d.transaction('r', [...new Set([...tables, d.sync, d.kv])], async () => {
    await requireLink(d, uid)
    const gone = await deletedGames(d)
    const out: Change[] = []
    for (const table of tables) {
      const t = table.name as TableName
      const known = new Map((await d.sync.where('id').startsWith(`${t}:`).toArray()).map((s) => [s.id, s]))
      for (const [id, o] of units(t, (await table.toArray()) as Row[])) {
        const h = fingerprint(t, o)
        const s = known.get(id)
        if (s?.h !== h || s.p) out.push({ doc: { id, d: canonical(o) }, h })
        known.delete(id)
      }
      for (const id of known.keys()) out.push({ doc: { id, d: null, ...(ofDeleted(id, gone) || isOldLog(t, split(id)[1]) ? { purge: true } : {}) }, h: null })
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
      if (isLog(t)) {
        const rows = doc.d === null ? [] : isOldLog(t, key) ? [JSON.parse(doc.d) as Row] : (JSON.parse(doc.d) as { rows: Row[] }).rows
        if (isOldLog(t, key)) {
          // Zeile übernehmen und vormerken: Das alte Einzeldokument wird beim Senden entfernt, die Zeile steckt dann im Bündel.
          for (const r of rows) if (!(await d.table(t).where('at').equals(r.at as number).filter((x: Row) => keyOf(t, x) === key).count())) await d.table(t).add(r)
          await d.sync.put({ id: doc.id, h: '' })
          continue
        }
        const h = await applyBundle(d, t, key, rows, (await d.sync.get(doc.id))?.h)
        await (doc.d === null ? d.sync.delete(doc.id) : d.sync.put({ id: doc.id, h }))
        continue
      }
      const local = (await d.table(t).get(key)) as Row | undefined
      const mine = local ? (JSON.parse(canonical(outgoing(t, local))) as Row) : null
      const mineH = mine && fingerprint(t, mine)
      const note = await d.sync.get(doc.id)
      const base = note?.h
      const mistake = doc.id.startsWith('cards:mi:')
      if (doc.d === null) {
        // Gelöscht wird nur, was hier unverändert ist. Eigene Fehler ändern sich auch ohne den Nutzer
        // (neue Erklärungen nach einem Update), da gilt das Löschen trotzdem.
        if (local && (base === mineH || (mistake && (base !== undefined || !local.lastDay)))) await d.table(t).delete(key)
        await d.sync.delete(doc.id)
        continue
      }
      const theirs = JSON.parse(doc.d) as Row
      const h = fingerprint(t, theirs)
      const save = (r: Row) => d.table(t).put(incoming(t, r, local))
      const remember = () => d.sync.put({ id: doc.id, h, ...(doc.id === SETTINGS ? { v: theirs.value } : {}) } satisfies SyncRow)
      if (!mine) {
        if (base === h) continue // hier gelöscht, dort unverändert: Löschen wird noch gesendet
        if (!(mistake && base !== undefined)) await save(theirs) // weggeworfene Fehler bleiben weg, das Löschen wird noch gesendet
      } else if (mineH !== h) {
        if (base === h) continue // nur hier geändert, wird noch gesendet
        await save(base === mineH ? theirs : merge(t, mine, theirs, base !== undefined, note?.v as Row | undefined))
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

/** Merkt sich den Inhalt der Einstellungen, solange sie noch dem letzten Abgleich entsprechen. Ältere Fassungen kannten nur den Fingerabdruck. */
async function noteSettings(d: TrainerDb): Promise<void> {
  await d.transaction('rw', d.kv, d.sync, async () => {
    const [row, note] = [await d.kv.get('settings'), await d.sync.get(SETTINGS)]
    if (!row || !note || note.v) return
    const out = outgoing('kv', row as unknown as Row)!
    if (fingerprint('kv', out) === note.h) await d.sync.put({ ...note, v: out.value })
  })
}

/** Holt, was im Konto neu ist, und sendet, was hier neu ist. */
export async function syncOnce(d: TrainerDb, remote: Remote, uid: string): Promise<{ pulled: number; pushed: number }> {
  let pulled = 0, pushed = 0
  const setRev = (rev: number) => d.transaction('rw', d.sync, async () => {
    await requireLink(d, uid)
    await d.sync.put({ id: META, uid, rev, fmt: FORMAT })
  })
  if ((await d.sync.get(META))?.fmt !== FORMAT)
    // Früher Gespeichertes einmal gepackt neu senden
    await d.transaction('rw', d.sync, async () => {
      const { rev } = await requireLink(d, uid)
      await d.sync.filter((s) => /^(games|cards):/.test(s.id)).modify({ p: 1 })
      await d.sync.put({ id: META, uid, rev, fmt: FORMAT })
    })
  await noteSettings(d)
  for (let round = 0; round < 8; round++) {
    let { rev } = await requireLink(d, uid)
    const head = await remote.head()
    if (head < rev) {
      // Leer, weil das Konto gelöscht wurde? Dann darf hier nichts mehr gesendet werden. Sonst alles noch einmal.
      if (remote.exists && !(await remote.exists())) throw new AccountGone('Das Konto gibt es nicht mehr.')
      await link(d, uid, true)
      rev = 0
    }
    if (head > rev) {
      await remote.changes(rev, async (docs) => {
        pulled += docs.length
        await applyRemote(d, uid, docs)
      })
      await tidy(d, uid)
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
        for (const c of batch) await (c.h ? d.sync.put({ id: c.doc.id, h: c.h, ...(c.doc.id === SETTINGS ? { v: (JSON.parse(c.doc.d!) as Row).value } : {}) }) : d.sync.delete(c.doc.id))
        await d.sync.put({ id: META, uid, rev: next, fmt: FORMAT })
      })
    }
    if (!beaten) return { pulled, pushed }
  }
  throw new Error('Ein anderes Gerät speichert gerade. Der Abgleich wird gleich wiederholt.')
}
