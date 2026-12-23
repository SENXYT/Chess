import { Chess, START_FEN, type Color } from './chess'
import { db, type GameRow } from './db'
import { nameOpening } from './opening-names'
import { splitPgn } from './repertoire'
import { getSettings } from './settings'
import { deletedGames } from './sync'

export interface ImportResult { added: number; known: number; skipped: number; /** früher gelöscht, deshalb ausgelassen */ deleted: string[] }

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
  const date = (h.UTCDate ?? h.Date ?? '').replace(/\./g, '-')
  const at = /^\d{4}-\d\d-\d\d$/.test(date) ? Date.parse(`${date}T${/^\d\d:\d\d:\d\d$/.test(h.UTCTime ?? '') ? h.UTCTime : '12:00:00'}Z`) : now
  const url = [h.GameId && `https://lichess.org/${h.GameId}`, h.Link, h.Site].find((x): x is string => !!x && /^https:\/\/(www\.)?(lichess\.org|chess\.com)\//.test(x))
  const elo = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : undefined)
  const id = url ? `${source === 'pgn' ? 'pgn' : source}:${url.split('/').pop()}` : `pgn:${hash(`${h.White}|${h.Black}|${date}|${moves.join(' ')}`)}`
  const result = (['1-0', '0-1', '1/2-1/2'].includes(h.Result ?? '') ? h.Result : '*') as GameRow['result']
  return {
    id, source, at, addedAt: now, white: h.White ?? 'Weiß', black: h.Black ?? 'Schwarz', myColor, result, moves, state: 'pending', evals: [],
    ...(url ? { url } : {}), ...(startFen ? { startFen } : {}), ...(elo(h.WhiteElo) ? { whiteElo: elo(h.WhiteElo) } : {}), ...(elo(h.BlackElo) ? { blackElo: elo(h.BlackElo) } : {}),
    ...(h.TimeControl ? { timeClass: timeClass(h.TimeControl) } : {}),
  }
}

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

export async function saveGames(rows: (GameRow | null)[], analyse: boolean): Promise<ImportResult> {
  const good = rows.filter((r): r is GameRow => r !== null)
  const res: ImportResult = { added: 0, known: 0, skipped: rows.length - good.length, deleted: [] }
  const gone = await deletedGames(db)
  for (const g of good) {
    if (await db.games.get(g.id)) {
      res.known++
      continue
    }
    if (gone.has(g.id)) {
      res.deleted.push(g.id)
      continue
    }
    const o = await nameOpening(g.moves, g.startFen).catch(() => null)
    await db.games.add({ ...g, ...(o ? { eco: o.eco, openingName: o.name } : {}), state: analyse ? 'running' : 'pending' })
    res.added++
  }
  return res
}

const VIA_PGN = 'Du kannst die Partien dort auch als PGN-Datei herunterladen und hier unter „PGN“ laden.'

/** Netzfehler werden in verständliche Meldungen übersetzt. */
async function get(url: string, accept: string, who: string, headers: Record<string, string> = {}): Promise<Response> {
  let res: Response
  try {
    res = await fetch(url, { headers: { Accept: accept, ...headers } })
  } catch {
    // Browser melden „offline“ und „Seite verweigert den Abruf“ gleich
    throw new Error(navigator.onLine === false ? 'Du bist gerade offline.' : `${who} lässt den Abruf gerade nicht zu. Versuche es später noch einmal. ${VIA_PGN}`)
  }
  if (res.status === 429) throw new Error(`${who} bremst gerade. Warte eine Minute und versuche es noch einmal.`)
  if (res.status === 404) throw new NotFound(`Diesen Benutzernamen gibt es bei ${who} nicht.`)
  if (!res.ok) throw new Error(`${who} meldet einen Fehler (${res.status}). ${VIA_PGN}`)
  return res
}
class NotFound extends Error {}

export async function importLichess(user: string, max: number, analyse: boolean): Promise<ImportResult> {
  const q = new URLSearchParams({ max: String(max), clocks: 'false', evals: 'false', opening: 'false', perfType: 'ultraBullet,bullet,blitz,rapid,classical,correspondence' })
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
  return saveGames(splitPgn(await res.text()).map((p) => parseGame(p, user, 'lichess', now)), analyse)
}

export async function importChesscom(user: string, max: number, analyse: boolean): Promise<ImportResult> {
  const base = `https://api.chess.com/pub/player/${encodeURIComponent(user.toLowerCase())}`
  const { archives } = (await (await get(`${base}/games/archives`, 'application/json', 'Chess.com')).json()) as { archives: string[] }
  const now = Date.now()
  const rows: (GameRow | null)[] = []
  for (const url of [...archives].reverse()) {
    if (rows.length >= max) break
    if (!url.startsWith('https://api.chess.com/')) continue
    const { games } = (await (await get(url, 'application/json', 'Chess.com')).json()) as { games: { pgn?: string; rules: string; end_time: number }[] }
    for (const g of [...games].reverse()) {
      if (rows.length >= max) break
      if (g.rules !== 'chess' || !g.pgn) continue
      const r = parseGame(g.pgn, user, 'chesscom', now)
      rows.push(r && { ...r, at: g.end_time * 1000 })
    }
  }
  return saveGames(rows, analyse)
}

export async function importPgnText(text: string, user: string, analyse: boolean): Promise<ImportResult> {
  const now = Date.now()
  const games = splitPgn(text)
  if (!games.length) throw new Error('Der Text ist leer.')
  const res = await saveGames(games.map((p) => parseGame(p, user, 'pgn', now)), analyse)
  if (!res.added && !res.known && !res.deleted.length) throw new Error('Darin habe ich keine lesbare Partie gefunden.')
  return res
}
