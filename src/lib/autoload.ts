import { useLiveQuery } from 'dexie-react-hooks'
import { continueQueue } from './analysis'
import { db, type GameRow } from './db'
import { importChesscom, importLichess, oldAccuracies } from './import'
import { getSettings } from './settings'

export type Site = 'lichess' | 'chesscom'
export const SITES = {
  lichess: { name: 'Lichess', field: 'lichessUser', load: importLichess },
  chesscom: { name: 'Chess.com', field: 'chesscomUser', load: importChesscom },
} as const
export const SITE_KEYS = Object.keys(SITES) as Site[]

/** Ergebnis der letzten Prüfung. Bleibt auf diesem Gerät (`LOCAL_KV` in sync.ts). */
export interface Checked { user: string; at: number; added: number; error?: string; /** Die echte Genauigkeit älterer Partien ist nachgetragen. */ real?: boolean }
export const AUTOLOAD_KEY = 'partien:automatisch'

/** Beim ersten Mal so viele wie die Vorgabe beim Laden von Hand, danach alles Neue bis zu dieser Grenze */
const FIRST = 20
const MOST = 50
/** Etwas überlappen: Manche Partien erscheinen erst später in der Liste. Bekannte werden übersprungen. */
const OVERLAP = 2 * 86_400_000
/** So lange liegt mindestens zwischen zwei Abrufen. Lichess liefert sofort, Chess.com mit Verspätung, dort lohnt öfteres Nachsehen. */
const GAP: Record<Site, number> = { lichess: 60_000, chesscom: 25_000 }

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
  await Promise.all(SITE_KEYS.map(async (site) => {
    const user = s[SITES[site].field]
    const last = (await load())[site]
    if (!user || (!force && last?.user === user && Date.now() - last.at < GAP[site])) return
    const newest = await newestGame(site, user)
    let result: Pick<Checked, 'added' | 'error'>
    let real = last?.user === user && last.real
    try {
      const { added } = await SITES[site].load(user, newest ? MOST : FIRST, s.autoAnalyse, newest && newest.at - OVERLAP)
      result = { added }
      if (added) await continueQueue()
      if (site === 'chesscom' && !real) real = await oldAccuracies(user).then(() => true, () => false)
    } catch (e) {
      result = { added: 0, error: (e as Error).message }
    }
    await db.transaction('rw', db.kv, async () => {
      await db.kv.put({ key: AUTOLOAD_KEY, value: { ...(await load()), [site]: { user, at: Date.now(), ...result, ...(real ? { real } : {}) } } })
    })
  }))
}

let queue: Promise<void> = Promise.resolve()
/** Holt neue Partien für alle eingetragenen Namen, nie zweimal zugleich. Ohne `force` höchstens so oft, wie `GAP` erlaubt. */
export function checkGames(force = false): Promise<void> {
  return (queue = queue.then(() => run(force)).catch(() => {}))
}

/** Wer gerade zurückkommt, hat vielleicht eben gespielt: erst oft nachsehen, danach nur noch ab und zu. */
export const nextCheck = (sinceReturn: number) => (sinceReturn < 15 * 60_000 ? 30_000 : 5 * 60_000)

/** Prüft beim Zurückkehren zur App, wenn wieder Internet da ist, und solange sie offen ist. */
export function watchGames(): () => void {
  let back = Date.now()
  let timer: ReturnType<typeof setTimeout>
  const check = () => {
    clearTimeout(timer)
    if (document.visibilityState !== 'visible') return
    void checkGames()
    timer = setTimeout(check, nextCheck(Date.now() - back))
  }
  const returned = () => { back = Date.now(); check() }
  // `focus` für zwei Apps nebeneinander: Dort bleibt die Seite die ganze Zeit sichtbar
  document.addEventListener('visibilitychange', returned)
  window.addEventListener('focus', returned)
  window.addEventListener('online', returned)
  check()
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', returned)
    window.removeEventListener('focus', returned)
    window.removeEventListener('online', returned)
  }
}

export function checkedText(c: Checked, now: number): string {
  if (c.error) return c.error
  const d = new Date(c.at)
  const time = `${d.toDateString() === new Date(now).toDateString() ? '' : `am ${d.toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} `}um ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`
  return `Zuletzt geprüft ${time}: ${c.added ? `${c.added} neue ${c.added === 1 ? 'Partie' : 'Partien'}` : 'keine neuen Partien'}.`
}

export const useChecked = () => useLiveQuery(load, [])
