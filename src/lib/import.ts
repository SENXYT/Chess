import { Chess, legalPosition, START_FEN, type Color } from './chess'
import { db, type GameRow } from './db'
import { nameOpening } from './opening-names'
import { splitPgn } from './repertoire'
import { getSettings } from './settings'
import { deletedGames } from './sync'

export interface ImportResult { added: number; known: number; skipped: number; /** früher gelöscht, deshalb ausgelassen */ deleted: string[]; /** neu oder schon da, in der Reihenfolge der Quelle */ ids: string[] }

export function parseGame(pgn: string, user: string, source: GameRow['source'], now: number): GameRow | null {
  const c = new Chess()
  try {
    c.loadPgn(pgn)
  } catch {
    return null
  }
  const h = c.getHeaders()
  const moves = c.history()
  if (moves.length < 4) return null
  if (h.Variant && !/^(standard|chess|from position)$/i.test(h.Variant)) return null
  const lc = (s?: string) => (s ?? '').trim().toLowerCase()
  const u = lc(user)
  const myColor: Color = u && lc(h.Black) === u ? 'b' : 'w'
  if (u && source !== 'pgn' && lc(h.White) !== u && lc(h.Black) !== u) return null
  const startFen = h.FEN && h.FEN !== START_FEN ? h.FEN : undefined
  if (startFen && !legalPosition(startFen)) return null // daran stürzt Stockfish ab
  const date = (h.UTCDate ?? h.Date ?? '').replace(/\./g, '-')
  const at = /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(`${date}T${/^\d\d:\d\d:\d\d$/.test(h.UTCTime ?? '') ? h.UTCTime : '12:00:00'}Z`) : now
  const url = [h.GameId && `https://lichess.org/${h.GameId}`, h.Link, h.Site].find((x): x is string => !!x && /^https:\/\/(www\.)?(lichess\.org|chess\.com)\//.test(x))?.replace(/[?#].*$/, '')
  const elo = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : undefined)
  const id = url ? `${source}:${gameNumber(url)}` : `pgn:${hash(`${h.White}|${h.Black}|${date}|${moves.join(' ')}`)}`
  const over = c.isCheckmate() ? (c.turn() === 'w' ? '0-1' : '1-0') : c.isStalemate() || c.isInsufficientMaterial() ? '1/2-1/2' : '*'
  const result = (['1-0', '0-1', '1/2-1/2'].includes(h.Result ?? '') ? h.Result : over) as GameRow['result']
  const named = (s: string | undefined, other: string) => (s && s !== '?' ? s : other)
  return {
    id, source, at, addedAt: now, white: named(h.White, 'Weiß'), black: named(h.Black, 'Schwarz'), myColor, result, moves, state: 'pending', evals: [],
    ...(url ? { url } : {}), ...(startFen ? { startFen } : {}), ...(elo(h.WhiteElo) ? { whiteElo: elo(h.WhiteElo) } : {}), ...(elo(h.BlackElo) ? { blackElo: elo(h.BlackElo) } : {}),
    ...(h.TimeControl ? { timeClass: timeClass(h.TimeControl) } : {}),
  }
}

/** Nummer der Partie aus ihrem Link, auch mit Zusatz am Ende (`/review`, `/black`) */
export const gameNumber = (url: string): string => (url.includes('lichess.org') ? /lichess\.org\/(\w{8})/.exec(url)?.[1] : [...url.matchAll(/\/(\d+)(?=\/|$)/g)].at(-1)?.[1]) ?? url.split('/').pop()!

function hash(s: string): string {
  let h = 5381
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0
  return h.toString(36) + s.length.toString(36)
}

export function timeClass(tc: string): string {
  const m = /^(\d+)(?:\+(\d+))?$/.exec(tc)
  if (!m) return tc.includes('/') ? 'Fernschach' : ''
  const t = Number(m[1]) + 40 * Number(m[2] ?? 0)
  return t < 180 ? 'Bullet' : t < 600 ? 'Blitz' : t < 1800 ? 'Schnell' : 'Klassisch'
}

/** Kopierte Partien haben manchmal keinen Link. Dann zählen Spieler, Züge und der Tag. */
async function sameGame(g: GameRow): Promise<GameRow | undefined> {
  const key = (x: GameRow) => `${x.white}|${x.black}|${x.moves.join(' ')}`.toLowerCase()
  return db.games.where('at').between(g.at - DAY, g.at + DAY).filter((x) => x.source !== 'computer' && !(x.url && g.url) && key(x) === key(g)).first()
}
const DAY = 86_400_000

export async function saveGames(rows: (GameRow | null)[], analyse: boolean): Promise<ImportResult> {
  const good = rows.filter((r): r is GameRow => r !== null)
  const res: ImportResult = { added: 0, known: 0, skipped: rows.length - good.length, deleted: [], ids: [] }
  const gone = await deletedGames(db)
  for (const g of good) {
    // Dieselbe Partie kann schon aus einer anderen Quelle stammen: eingefügt oder automatisch geladen.
    const ids = [g.id, ...(g.url ? ['pgn', g.url.includes('lichess.org') ? 'lichess' : 'chesscom'].map((k) => `${k}:${gameNumber(g.url!)}`) : [])]
    const twin = (await db.games.bulkGet(ids)).find((x) => !!x) ?? (await sameGame(g))
    if (twin) {
      res.known++
      res.ids.push(twin.id)
      continue
    }
    const dropped = ids.filter((id) => gone.has(id))
    if (dropped.length) {
      res.deleted.push(...dropped) // so, wie sie gelöscht wurde, sonst lässt sie sich nicht zurückholen
      continue
    }
    const o = await nameOpening(g.moves, g.startFen).catch(() => null)
    // Noch einmal nachsehen: Ein zweiter Tab oder das automatische Laden kann schneller gewesen sein.
    const added = await db.transaction('rw', db.games, async () => {
      if (await db.games.get(g.id)) return false
      await db.games.add({ ...g, ...(o ? { eco: o.eco, openingName: o.name } : {}), state: analyse ? 'running' : 'pending' })
      return true
    })
    res.ids.push(g.id)
    if (added) res.added++
    else res.known++
  }
  return res
}

const VIA_PGN = 'Du kannst die Partien dort auch als PGN-Datei herunterladen und unter „Spielen“, „Deine Partien“ als PGN laden.'

/** Wird die App mitten im Abruf verlassen, kommt manchmal nie eine Antwort. Dann nicht ewig warten. */
const WAIT = 30_000

/** Netzfehler werden in verständliche Meldungen übersetzt. */
export async function get(url: string, accept: string, who: string, headers: Record<string, string> = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { cache: 'no-cache', headers: { Accept: accept, ...headers }, signal: AbortSignal.timeout(WAIT) })
  } catch {
    // Browser melden „offline“ und „Seite verweigert den Abruf“ gleich
    throw new Error(navigator.onLine === false ? 'Du bist gerade offline.' : `${who} lässt den Abruf gerade nicht zu. Versuche es später noch einmal. ${VIA_PGN}`)
  }
  if (res.status === 429) throw new Error(`${who} bremst gerade. Warte eine Minute und versuche es noch einmal.`)
  if (res.status === 404) throw new NotFound(`Diesen Benutzernamen gibt es bei ${who} nicht.`)
  if (!res.ok) throw new Error(`${who} meldet einen Fehler (${res.status}). ${VIA_PGN}`)
  return res
}
export class NotFound extends Error {}
/** Bricht die Verbindung mittendrin ab oder kommt statt der Liste eine Fehlerseite, soll auch das verständlich dastehen. */
async function read<T>(res: Response, who: string, how: (r: Response) => Promise<T>): Promise<T> {
  try {
    return await how(res)
  } catch {
    throw new Error(`Die Antwort von ${who} kam nicht vollständig an. Versuche es noch einmal.`)
  }
}
export const getJson = async (url: string, who: string): Promise<unknown> => read(await get(url, 'application/json', who), who, (r) => r.json())
export const getText = async (url: string, accept: string, who: string): Promise<string> => read(await get(url, accept, who), who, (r) => r.text())

/** `since`: nur Partien ab diesem Zeitpunkt */
export async function importLichess(user: string, max: number, analyse: boolean, since?: number): Promise<ImportResult> {
  const q = new URLSearchParams({ max: String(max), clocks: 'false', evals: 'false', opening: 'false', perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence' })
  if (since) q.set('since', String(since))
  const name = encodeURIComponent(user)
  const key = (await getSettings()).explorerToken
  let res: Response
  try {
    res = await get(`https://lichess.org/api/games/user/${name}?${q}`, 'application/x-chess-pgn', 'Lichess', key ? { Authorization: `Bearer ${key}` } : {})
  } catch (e) {
    if (!(e instanceof NotFound)) throw e
    // Lichess antwortet auch dann mit 404, wenn es den Abruf ablehnt – also nachsehen, ob es den Namen gibt.
    await get(`https://lichess.org/api/user/${name}`, 'application/json', 'Lichess')
    throw new Error(`Den Namen gibt es, aber Lichess gibt die Partien gerade nicht heraus. ${VIA_PGN}`)
  }
  const now = Date.now()
  return saveGames(splitPgn(await read(res, 'Lichess', (r) => r.text())).map((p) => parseGame(p, user, 'lichess', now)), analyse)
}

/** Monate von jetzt zurück bis `from`, wie Chess.com sie schreibt: „2026/12“ */
export function monthsBack(from: number, now: number): string[] {
  const list: string[] = []
  const d = new Date(now), end = new Date(from)
  for (let m = d.getUTCFullYear() * 12 + d.getUTCMonth(); m >= end.getUTCFullYear() * 12 + end.getUTCMonth(); m--) list.push(`${Math.floor(m / 12)}/${String((m % 12) + 1).padStart(2, '0')}`)
  return list
}

interface ListedGame { url?: string; pgn?: string; rules: string; end_time: number; /** nur, wenn die Partie dort schon ausgewertet wurde */ accuracies?: { white: number; black: number } }
const chesscomMonth = async (url: string) => ((await getJson(url, 'Chess.com')) as { games: ListedGame[] }).games

/** Übernimmt die echte Genauigkeit für Partien, die schon hier sind. Oft wird erst nach dem Laden bei Chess.com ausgewertet. */
export async function keepAccuracies(games: ListedGame[]): Promise<void> {
  const real = new Map(games.flatMap((g) => (g.accuracies && g.url ? [[gameNumber(g.url), { w: g.accuracies.white, b: g.accuracies.black }] as const] : [])))
  const rows = await db.games.where('id').anyOf([...real.keys()].flatMap((n) => [`chesscom:${n}`, `pgn:${n}`])).toArray()
  for (const r of rows) {
    const x = real.get(r.id.split(':')[1]!)!
    if (r.chesscomAccuracy?.w !== x.w || r.chesscomAccuracy.b !== x.b) await db.games.update(r.id, { chesscomAccuracy: x })
  }
}

/** Einmalig für Partien, die vor dieser Möglichkeit geladen wurden: höchstens die letzten sechs Monate, in denen es welche gibt */
export async function oldAccuracies(user: string): Promise<void> {
  const at = (await db.games.where('id').startsWith('chesscom:').toArray()).filter((g) => !g.chesscomAccuracy).map((g) => new Date(g.at))
  const months = [...new Set(at.map((d) => `${d.getUTCFullYear()}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`))].sort().reverse().slice(0, 6)
  for (const m of months) await keepAccuracies(await chesscomMonth(`https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}/games/${m}`))
}

export async function importChesscom(user: string, max: number, analyse: boolean, since = 0): Promise<ImportResult> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}`
  const now = Date.now()
  // Der laufende Monat ist immer dabei, auch wenn die zwischengespeicherte Übersicht ihn noch nicht kennt. Für Neues reichen die letzten Monate, das spart einen Abruf.
  const recent = monthsBack(since || now, now).map((m) => `${base}/games/${m}`)
  const archives = since ? recent.reverse() : [...new Set([...((await getJson(`${base}/games/archives`, 'Chess.com')) as { archives: string[] }).archives, ...recent])]
  const rows: (GameRow | null)[] = []
  const lists: ListedGame[] = []
  let done = false
  for (const url of [...archives].reverse()) {
    if (done || rows.length >= max) break
    if (!url.startsWith('https://api.chess.com/')) continue
    const games = await chesscomMonth(url)
    lists.push(...games)
    for (const g of [...games].reverse()) {
      done = g.end_time * 1000 < since
      if (done || rows.length >= max) break
      if (g.rules !== 'chess' || !g.pgn) continue
      const r = parseGame(g.pgn, user, 'chesscom', now)
      rows.push(r && { ...r, at: g.end_time * 1000 })
    }
  }
  const res = await saveGames(rows, analyse)
  await keepAccuracies(lists)
  return res
}

const players = (pgn: string) => [...pgn.matchAll(/^\[(?:White|Black) "([^"]*)"\]/gm)].map((m) => m[1]!.trim().toLowerCase())

export async function importPgnText(text: string, user: string, analyse: boolean): Promise<ImportResult> {
  const now = Date.now()
  const games = splitPgn(text)
  if (!games.length) throw new Error('Der Text ist leer.')
  // Steht der eingetippte Name nicht in der Partie, zählt ein anderer gespeicherter. Sonst wäre es immer Weiß.
  const s = await getSettings(), names = [user, s.lichessUser, s.chesscomUser].filter(Boolean)
  const mine = (p: string) => { const h = players(p); return names.find((n) => h.includes(n.trim().toLowerCase())) ?? user }
  const res = await saveGames(games.map((p) => parseGame(p, mine(p), 'pgn', now)), analyse)
  if (!res.added && !res.known && !res.deleted.length) throw new Error('Darin habe ich keine lesbare Partie gefunden.')
  return res
}
