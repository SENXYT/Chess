import { useLiveQuery } from 'dexie-react-hooks'
import type { CoachId } from '../data/coaches'
import { db } from './db'

export interface Settings {
  theme: 'auto' | 'light' | 'dark'
  board: 'schiefer' | 'holz' | 'salbei' | 'kontrast'
  pieces: 'cburnett' | 'linie'
  sound: boolean
  minutes: 10 | 20 | 40 | 60
  coach: boolean
  botLevel: number
  style: 'ruhig' | 'angriff' | 'gemischt'
  startRating: number
  onboarded: boolean
  lichessUser: string
  chesscomUser: string
  explorerToken: string
  /** '' = noch nicht gewählt */
  coachId: '' | 'aus' | CoachId
  /** Spricht der Coach von selbst, erst nach dem Antippen oder gar nicht? */
  voice: 'immer' | 'tippen' | 'aus'
  /** Partien gegen den Coach, der jeden Zug kommentiert, oder gegen den stillen Computer */
  playWith: 'coach' | 'computer'
  /** Hilfen beim Spielen gegen den Coach: Rückmeldung zu jedem Zug, Balken, Drohungen (rot), Vorschläge (grün) */
  liveFeedback: boolean
  liveBar: boolean
  liveThreats: boolean
  liveTips: boolean
  /** Bei Aufgaben das Ziel nennen („Setze in zwei Zügen matt“) */
  puzzleGoals: boolean
  /** Hat der Nutzer gesagt, welche Eröffnungen er schon kann? */
  openingsChosen: boolean
  /** So viele eigene Fehler je Runde, 0 = alle */
  mistakeRound: 5 | 10 | 20 | 0
  /** Hinweis auf die Eröffnungsstatistik ausgeblendet */
  explorerHintOff: boolean
  lastBackup: number
  installedAt: number
  backupSnooze: number
  autoAnalyse: boolean
  /** Fassung des Aussehens. Fehlt sie, stammt der Stand aus der Zeit, als „Schiefer“ die Vorgabe war. */
  look: number
}

export const DEFAULTS: Settings = {
  theme: 'auto',
  board: 'holz',
  pieces: 'cburnett',
  sound: true,
  minutes: 20,
  coach: true,
  botLevel: 500,
  style: 'gemischt',
  startRating: 500,
  onboarded: false,
  lichessUser: '',
  chesscomUser: '',
  explorerToken: '',
  coachId: '',
  voice: 'immer',
  playWith: 'coach',
  liveFeedback: true,
  liveBar: true,
  liveThreats: true,
  liveTips: false,
  puzzleGoals: true,
  openingsChosen: false,
  mistakeRound: 10,
  explorerHintOff: false,
  lastBackup: 0,
  installedAt: 0,
  backupSnooze: 0,
  autoAnalyse: true,
  look: 2,
}

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  const old = (row?.value as Partial<Settings>) ?? {}
  const s = { ...DEFAULTS, ...old }
  // Einmalig auf das neue Holzbrett umstellen. Wer Schiefer lieber mag, wählt es danach wieder und behält es.
  if (!old.look && old.board === 'schiefer') s.board = 'holz'
  // Frühere Fassung kannte auch „nur bei Partien“
  return s.voice === 'tippen' || s.voice === 'aus' ? s : { ...s, voice: 'immer' }
}

export async function saveSettings(patch: Partial<Settings>): Promise<void> {
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: 'settings', value: { ...(await getSettings()), ...patch } })
  })
}

/** undefined, solange noch geladen wird */
export function useSettings(): Settings | undefined {
  return useLiveQuery(getSettings, [])
}
