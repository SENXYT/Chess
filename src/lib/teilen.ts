import { db } from './db'
import { getJson, getText, importPgnText, keepAccuracies, monthsBack, NotFound, parseGame, saveGames, type ImportResult } from './import'
import { splitPgn } from './repertoire'

export interface SharedLink { id: string; names: string[] }

/** Was Chess.com beim Teilen kopiert: „… #Schachspiel an: Anna gegen Bert - https://www.chess.com/game/123“. In jeder Sprache stehen die Namen zwischen Doppelpunkt und Strich. */
export function sharedLink(text: string): SharedLink | null {
  const id = /chess\.com\/(?:[a-z-]+\/)*(\d+)/i.exec(text)?.[1]
  if (!id) return null
  const n = /:\s*([\w-]+)\s+(?:.*\s)?([\w-]+)\s+[-–—]\s*https?:/.exec(text)
  return { id, names: n ? [n[1]!, n[2]!] : [] }
}

/** Ältere geteilte Partien: so viele Monate zurück */
const BACK = 6
const head = (pgn: string, tag: string) => new RegExp(`\\[${tag} "([^"]*)"\\]`).exec(pgn)?.[1] ?? ''
const start = (pgn: string) => `${head(pgn, 'UTCDate')} ${head(pgn, 'UTCTime')}`
const list = (name: string, month: string) => `https://api.chess.com/pub/player/${encodeURIComponent(name.toLowerCase())}/games/${month}`

interface Listed { url: string; rules: string; accuracies?: { white: number; black: number }; pgn?: string; end_time: number }
const num = (g: Listed) => Number(g.url.split('/').pop())
/** Fernpartien haben eine eigene, viel kleinere Zählung. Für „älter oder neuer“ taugen sie nicht. */
const live = (g: Listed) => !g.url.includes('/daily/')

async function games(name: string, month: string): Promise<Listed[]> {
  try {
    return ((await getJson(list(name, month), 'Chess.com')) as { games: Listed[] }).games
  } catch (e) {
    if (e instanceof NotFound) return [] // geschlossenes Konto
    throw e
  }
}

/** Dieselbe Liste als Text hat einen eigenen Zwischenspeicher, aber andere Nummern. Eindeutig ist die Partie nur, wenn genau eine zwischen den beiden neu dazugekommen ist. */
async function fromText({ id, names: [a, b] }: SharedLink, name: string, month: string, seen: Listed[]): Promise<string | null> {
  const old = new Set(seen.map((g) => start(g.pgn ?? '')))
  if (seen.some((g) => live(g) && num(g) > Number(id))) return null
  const both = [a!, b!].map((x) => x.toLowerCase()).sort().join()
  const fresh = splitPgn(await getText(`${list(name, month)}/pgn`, 'application/x-chess-pgn', 'Chess.com'))
    .filter((p) => [head(p, 'White'), head(p, 'Black')].map((x) => x.toLowerCase()).sort().join() === both && !old.has(start(p)))
  return fresh.length === 1 ? fresh[0]! : null
}

/** Eine Partie zu ihrem Link. Einzeln gibt Chess.com sie nicht heraus, sie steht aber in den Listen beider Spieler. */
async function findShared(link: SharedLink, user: string, now: number, wait: () => Promise<unknown>): Promise<{ pgn: string; url?: string; at?: number; listed?: Listed } | null> {
  const me = user.toLowerCase()
  const other = link.names.filter((n) => n.toLowerCase() !== me)
  // Der Gegner zuerst: Chess.com liefert eine Liste eine Weile unverändert aus, sobald jemand sie abgefragt hat. Die eigene fragt die App ständig ab, die des Gegners fast nie jemand.
  const who = other.length < 2 && me ? [...other, me] : other
  const months = monthsBack(now, now).concat(monthsBack(now - BACK * 30 * DAY, now).slice(1, BACK))
  let seen: Listed[] = []
  for (const month of months) {
    let older = true
    for (const n of who) {
      const g = await games(n, month)
      const hit = g.find((x) => num(x) === Number(link.id))
      if (hit?.pgn) return { pgn: hit.pgn, url: hit.url, at: hit.end_time * 1000, listed: hit }
      if (month === months[0]) seen = [...seen, ...g]
      // Nummern steigen mit der Zeit: Gibt es kleinere, liegt die Partie nicht weiter zurück.
      older &&= g.every((x) => !live(x) || num(x) > Number(link.id))
    }
    if (!older) break
  }
  if (link.names.length < 2) return null
  await wait()
  const pgn = await fromText(link, who[0]!, months[0]!, seen)
  return pgn ? { pgn } : null
}
const DAY = 86_400_000

/** Eingefügter Text: die Partie selbst oder nur der geteilte Link von Chess.com */
export async function importCopied(text: string, user: string, analyse: boolean, now = Date.now(), wait: () => Promise<unknown> = () => new Promise((r) => setTimeout(r, 15_000))): Promise<ImportResult> {
  if (/(?:^|\s)\d+\.+\s*[a-zA-Z]/.test(text)) return importPgnText(text, user, analyse)
  const link = sharedLink(text)
  if (!link) throw new Error(/^https?:\/\/\S+$/.test(text.trim()) ? 'Diesen Link kennt die App nicht. Es geht mit Links zu Partien bei Chess.com.' : 'Es ist noch keine Partie kopiert. Wie das geht, steht unten.')
  /** Schon da, zum Beispiel durch das automatische Laden */
  const here = async (): Promise<ImportResult | null> => {
    const old = (await db.games.bulkGet([`chesscom:${link.id}`, `pgn:${link.id}`])).find((x) => !!x)
    return old ? { added: 0, known: 1, skipped: 0, deleted: [], ids: [old.id] } : null
  }
  const old = await here()
  if (old) return old
  if (!user && !link.names.length) throw new Error('Trag zuerst in den Einstellungen deinen Namen bei Chess.com ein.')
  const found = await findShared(link, user, now, wait)
  if (!found) {
    const meanwhile = await here()
    if (meanwhile) return meanwhile
    throw new Error('Chess.com gibt diese Partie noch nicht heraus. Versuche es in ein paar Minuten noch einmal.')
  }
  const g = parseGame(found.pgn, user, 'pgn', now)
  if (!g) throw new Error('Diese Partie kann die App nicht auswerten. Sie ist zu kurz oder hat andere Regeln.')
  const res = await saveGames([{ ...g, id: `chesscom:${link.id}`, source: 'chesscom', url: found.url ?? `https://www.chess.com/game/live/${link.id}`, ...(found.at ? { at: found.at } : {}) }], analyse)
  if (found.listed) await keepAccuracies([found.listed])
  return res
}
