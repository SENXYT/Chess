import Dexie from 'dexie'
import { useSyncExternalStore } from 'react'
import { kontoConfig, type KontoConfig } from '../konto-config'
import { autoResume, stopAnalysis } from './analysis'
import { dataTables, db } from './db'
import type { Cloud } from './konto-firebase'
import { saveSettings } from './settings'
import { AccountGone, getLink, hasLocalData, link, LinkChanged, localChanges, syncOnce, unlink, wipe } from './sync'

/** Nur für die Browsertests (`npm run e2e:konto`): Konten gegen den Firebase-Emulator auf diesem Rechner */
const emulator = import.meta.env.MODE === 'emulator'
const config: KontoConfig | null = emulator ? { apiKey: 'demo', authDomain: 'localhost', projectId: 'demo-schach' } : kontoConfig
export const kontoEnabled = config !== null

export interface KontoState {
  /**
   * aus: nie angemeldet (Firebase ist nicht geladen) · abgemeldet · angemeldet
   * abgelaufen: Gerät gehört zu einem Konto, aber die Anmeldung gilt nicht mehr
   * waehlen: hier und im Konto liegen Daten · fremd: hier liegen Daten eines anderen Kontos
   */
  status: 'aus' | 'laden' | 'abgemeldet' | 'angemeldet' | 'abgelaufen' | 'waehlen' | 'fremd'
  email: string
  sync: 'laeuft' | 'fertig' | 'offline' | 'fehler'
  last: number
  error: string
  /** Das Konto wurde auf einem anderen Gerät gelöscht */
  gone: boolean
}
let state: KontoState = { status: 'aus', email: '', sync: 'fertig', last: 0, error: '', gone: false }
const listeners = new Set<() => void>()
const set = (p: Partial<KontoState>) => {
  state = { ...state, ...p }
  listeners.forEach((f) => f())
}
export const useKonto = () => useSyncExternalStore((cb) => (listeners.add(cb), () => listeners.delete(cb)), () => state)

/** Steht noch nicht fest, welcher Stand auf diesem Gerät gilt? Dann keine neuen Partien laden: Sie könnten im Konto schon gelöscht sein. */
export const unsettled = (k: KontoState) => k.status === 'laden' || k.status === 'waehlen' || k.status === 'fremd' || (k.status === 'angemeldet' && !k.last && k.sync === 'laeuft')

const FLAG = 'schach-konto'
let cloud: Cloud | null = null
let uid: string | null = null
let loading: Promise<Cloud> | null = null
/** Während An- und Abmelden entscheidet die jeweilige Funktion, nicht der Beobachter. */
let first: (() => void) | null = null

/** Lädt Firebase und wartet, bis feststeht, ob jemand angemeldet ist. */
export function openKonto(): Promise<Cloud> {
  if (!config) return Promise.reject(new Error('Konten sind nicht eingerichtet.'))
  loading ??= (async () => {
    set({ status: 'laden' })
    try {
      const c = (await import('./konto-firebase')).connect(config, emulator)
      cloud = c
      const known = new Promise<void>((r) => (first = r))
      let queue: Promise<void> = Promise.resolve()
      c.watch((u) => {
        queue = queue.then(() => onUser(u)).catch((e) => set({ sync: 'fehler', error: message(e) })).finally(() => first?.())
      })
      await known
      return c
    } catch (e) {
      loading = null
      set({ status: 'aus' })
      throw e
    }
  })()
  return loading
}

async function onUser(u: { uid: string; email: string } | null): Promise<void> {
  const l = await getLink(db)
  if (!u) {
    uid = null
    set({ status: l ? 'abgelaufen' : 'abgemeldet', ...(l ? {} : { email: '' }) })
    return
  }
  localStorage.setItem(FLAG, '1')
  uid = u.uid
  set({ email: u.email, error: '', gone: false })
  if (l?.uid === u.uid) return ready()
  if (l) return set({ status: 'fremd' })
  if (await hasLocalData(db)) {
    let filled: boolean
    try {
      filled = (await cloud!.remote(u.uid).head()) > 0
    } catch {
      filled = true // Unklar, also lieber fragen
    }
    if (filled) return set({ status: 'waehlen' })
  }
  await link(db, u.uid, true)
  ready()
}

function ready() {
  set({ status: 'angemeldet', sync: 'laeuft', last: 0 })
  void syncNow()
}

/** Antwort auf „waehlen“ und „fremd“ */
export async function chooseData(keepLocal: boolean): Promise<void> {
  if (!uid) return
  if (!keepLocal) stopAnalysis()
  await link(db, uid, keepLocal)
  ready()
}

let current: Promise<boolean> | null = null
let again = false
/** Gleicht ab. true = alles ist im Konto. */
export function syncNow(): Promise<boolean> {
  if (current) {
    again = true
    return current
  }
  const run = (async () => {
    let me = uid
    try {
      do {
        again = false
        me = uid
        if (!cloud || !me || state.status !== 'angemeldet') return false
        if (!navigator.onLine) {
          set({ sync: 'offline' })
          return false
        }
        set({ sync: 'laeuft' })
        const id = me
        const once = () => syncOnce(db, cloud!.remote(id), id)
        const r = await (navigator.locks ? navigator.locks.request('schach-konto', once) : once())
        set({ sync: 'fertig', last: Date.now(), error: '' })
        if (r.pulled) void autoResume()
      } while (again)
      return true
    } catch (e) {
      if (e instanceof AccountGone) await leaveGone(me) // nicht `uid`: Firebase hat das Gerät dann schon selbst abgemeldet
      else if (!(e instanceof LinkChanged)) set(isOffline(e) ? { sync: 'offline' } : { sync: 'fehler', error: message(e) })
      return false
    }
  })()
  current = run
  // Erst nach der Zuweisung freigeben: Ohne Internet endet der Lauf sofort.
  void run.then(() => {
    current = null
    if (again) void syncNow()
  })
  return run
}

/** Das Konto wurde woanders gelöscht: Dieses Gerät arbeitet ohne Konto weiter, sein Stand bleibt. */
async function leaveGone(me: string | null): Promise<void> {
  if ((await getLink(db))?.uid !== me) return
  await unlink(db)
  localStorage.removeItem(FLAG)
  uid = null
  await cloud?.logout().catch(() => {})
  set({ status: 'abgemeldet', email: '', sync: 'fertig', error: '', gone: true })
}

// ---- Von selbst speichern ----
const dirty = new Set<string>()
let timer: ReturnType<typeof setTimeout> | undefined
let since = 0
const QUIET = 4000
const LONGEST = 45_000

async function flush() {
  clearTimeout(timer)
  timer = undefined
  since = 0
  if (state.status !== 'angemeldet' || !uid || !dirty.size) return
  const names = [...dirty]
  dirty.clear()
  // Erst hier nachsehen: Auch der Abgleich selbst schreibt in die Datenbank, das braucht keine neue Runde.
  const n = await localChanges(db, uid, names).then((c) => c.length, () => 0)
  if (n && !(await syncNow())) names.forEach((x) => dirty.add(x))
}

/** Beim Start der App. Ohne früheres Anmelden bleibt Firebase ungeladen. */
export function startKonto(): () => void {
  if (!kontoEnabled) return () => {}
  if (localStorage.getItem(FLAG)) void openKonto().catch(() => {})
  const names = dataTables(db).map((t) => t.name)
  const changed = (parts: Record<string, unknown>) => {
    if (state.status !== 'angemeldet') return
    for (const n of names) if (Object.keys(parts).some((k) => k.startsWith(`idb://${db.name}/${n}/`))) dirty.add(n)
    if (!dirty.size) return
    since ||= Date.now()
    clearTimeout(timer)
    timer = setTimeout(() => void flush(), Math.max(0, Math.min(QUIET, since + LONGEST - Date.now())))
  }
  const visible = () => {
    if (document.visibilityState === 'hidden') void flush()
    else if (Date.now() - state.last > 30_000) wake()
  }
  const wake = () => {
    if (state.status === 'angemeldet') void syncNow()
    else if (state.status === 'aus' && localStorage.getItem(FLAG)) void openKonto().catch(() => {})
  }
  const every = setInterval(() => document.visibilityState === 'visible' && wake(), 5 * 60_000)
  Dexie.on('storagemutated', changed)
  document.addEventListener('visibilitychange', visible)
  window.addEventListener('online', wake)
  return () => {
    clearInterval(every)
    clearTimeout(timer)
    Dexie.on('storagemutated').unsubscribe(changed)
    document.removeEventListener('visibilitychange', visible)
    window.removeEventListener('online', wake)
  }
}

// ---- Aktionen der Kontoseite ----
export const register = async (email: string, password: string) => (await openKonto()).register(email.trim(), password)
export const login = async (email: string, password: string) => (await openKonto()).login(email.trim(), password)
export const resetPassword = async (email: string) => (await openKonto()).resetPassword(email.trim())

/** Meldet ab und leert das Gerät. false = es gibt hier noch Ungespeichertes und `force` fehlt. */
export async function logout(force = false): Promise<boolean> {
  const c = await openKonto()
  if (state.status === 'angemeldet' && !force) {
    stopAnalysis()
    if (!(await syncNow())) return false
  }
  stopAnalysis()
  const l = await getLink(db)
  // Bei „waehlen“ und „fremd“ gehören die Daten hier nicht zu diesem Konto: Sie bleiben liegen.
  if (l && l.uid === uid) {
    await wipe(db)
    await saveSettings({ installedAt: Date.now() })
  }
  localStorage.removeItem(FLAG)
  await c.logout()
  return true
}

/** Löscht Konto und Kontodaten. Der Stand auf diesem Gerät bleibt. */
export async function removeAccount(password: string): Promise<void> {
  const c = await openKonto()
  await c.confirmPassword(password)
  await unlink(db)
  try {
    await c.remove()
  } catch (e) {
    if (uid) await link(db, uid, true) // Konto gibt es noch, also weiter damit arbeiten
    throw e
  }
  localStorage.removeItem(FLAG)
}

const code = (e: unknown) => String((e as { code?: unknown })?.code ?? '')
const isOffline = (e: unknown) => !navigator.onLine || /network-request-failed|unavailable/.test(code(e)) || (e instanceof TypeError && /fetch|load/i.test(e.message))
const TEXT: Record<string, string> = {
  'auth/email-already-in-use': 'Für diese E-Mail gibt es schon ein Konto. Melde dich an.',
  'auth/invalid-email': 'Das ist keine gültige E-Mail-Adresse.',
  'auth/missing-email': 'Bitte gib deine E-Mail-Adresse ein.',
  'auth/weak-password': 'Das Passwort ist zu einfach. Nimm mindestens 8 Zeichen.',
  'auth/password-does-not-meet-requirements': 'Das Passwort ist zu einfach. Nimm mindestens 8 Zeichen.',
  'auth/invalid-credential': 'E-Mail oder Passwort stimmt nicht.',
  'auth/wrong-password': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-not-found': 'E-Mail oder Passwort stimmt nicht.',
  'auth/user-disabled': 'Dieses Konto ist gesperrt.',
  'auth/too-many-requests': 'Zu viele Versuche. Warte ein paar Minuten.',
  'auth/quota-exceeded': 'Heute gab es zu viele Anfragen. Versuch es morgen wieder.',
  'resource-exhausted': 'Der kostenlose Speicher ist gerade ausgelastet. Deine Daten bleiben auf diesem Gerät und werden später gesendet. Hört das nach ein paar Tagen nicht auf, ist der Platz voll.',
  'permission-denied': 'Der Speicher lehnt den Zugriff ab. Die Regeln im Firebase-Projekt fehlen oder sind falsch.',
}
export function message(e: unknown): string {
  if (isOffline(e)) return 'Keine Verbindung zum Internet.'
  return TEXT[code(e)] ?? (e instanceof Error ? e.message : String(e))
}
