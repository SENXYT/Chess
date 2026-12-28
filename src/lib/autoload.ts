import { useLiveQuery } from 'dexie-react-hooks'
import { runQueue } from './analysis'
import { db, type GameRow } from './db'
import { importChesscom, importLichess } from './import'
import { getSettings } from './settings'

export type Site = 'lichess' | 'chesscom'
export const SITES = {
  lichess: { name: 'Lichess', field: 'lichessUser', load: importLichess },
  chesscom: { name: 'Chess.com', field: 'chesscomUser', load: importChesscom },
} as const
export const SITE_KEYS = Object.keys(SITES) as Site[]

/** Ergebnis der letzten Prüfung. Bleibt auf diesem Gerät (`LOCAL_KV` in sync.ts). */
export interface Checked { user: string; at: number; added: number; error?: string }
export const AUTOLOAD_KEY = 'partien:automatisch'

/** Beim ersten Mal so viele wie die Vorgabe beim Laden von Hand, danach alles Neue bis zu dieser Grenze */
const FIRST = 20
const MOST = 50
/** Etwas überlappen: Manche Partien erscheinen erst später in der Liste. Bekannte werden übersprungen. */
const OVERLAP = 2 * 86_400_000
const GAP = 2 * 60_000

/** Macht aus „@Name“ oder der Adresse der Profilseite den bloßen Namen. */
export function cleanName(input: string): string {
  const s = input.trim().replace(/[?#].*$/, '').replace(/\/+$/, '')
  return (/(?:lichess\.org\/@|chess\.com\/(?:[a-z]{2}\/)?member)\/([^/]+)/i.exec(s)?.[1] ?? s).replace(/^@/, '').trim()
}

async function newestGame(site: Site, user: string): Promise<GameRow | undefined> {
  const u = user.toLowerCase()
  return db.games.orderBy('at').reverse().filter((g) => g.source === site && (g.white.toLowerCase() === u || g.black.toLowerCase() === u)).first()
}

const load = async () => ((await db.kv.get(AUTOLOAD_KEY))?.value as Partial<Record<Site, Checked>> | undefined) ?? {}

async function run(force: boolean): Promise<void> {
  const s = await getSettings()
  if (!s.onboarded || navigator.onLine === false) return
  for (const site of SITE_KEYS) {
    const user = s[SITES[site].field]
    const last = (await load())[site]
    if (!user || (!force && last?.user === user && Date.now() - last.at < GAP)) continue
    const newest = await newestGame(site, user)
    let result: Pick<Checked, 'added' | 'error'>
    try {
      const { added } = await SITES[site].load(user, newest ? MOST : FIRST, s.autoAnalyse, newest && newest.at - OVERLAP)
      result = { added }
      if (added) void runQueue()
    } catch (e) {
      result = { added: 0, error: (e as Error).message }
    }
    await db.transaction('rw', db.kv, async () => {
      await db.kv.put({ key: AUTOLOAD_KEY, value: { ...(await load()), [site]: { user, at: Date.now(), ...result } } })
    })
  }
}

let queue: Promise<void> = Promise.resolve()
/** Holt neue Partien für alle eingetragenen Namen, nie zweimal zugleich. Ohne `force` höchstens alle zwei Minuten. */
export function checkGames(force = false): Promise<void> {
  return (queue = queue.then(() => run(force)).catch(() => {}))
}

/** Prüft beim Zurückkehren zur App, wenn wieder Internet da ist, und ab und zu, solange sie offen ist. */
export function watchGames(): () => void {
  const check = () => { if (document.visibilityState === 'visible') void checkGames() }
  const every = setInterval(check, 10 * 60_000)
  document.addEventListener('visibilitychange', check)
  window.addEventListener('online', check)
  return () => {
    clearInterval(every)
    document.removeEventListener('visibilitychange', check)
    window.removeEventListener('online', check)
  }
}

export function checkedText(c: Checked, now: number): string {
  if (c.error) return c.error
  const d = new Date(c.at)
  const time = `${d.toDateString() === new Date(now).toDateString() ? '' : `am ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} `}um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
  return `Zuletzt geprüft ${time}: ${c.added ? `${c.added} neue ${c.added === 1 ? 'Partie' : 'Partien'}` : 'keine neuen Partien'}.`
}

export const useChecked = () => useLiveQuery(load, [])
