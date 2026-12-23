import { useLiveQuery } from 'dexie-react-hooks'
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
  coachId: '' | 'frieda' | 'konrad' | 'jojo' | 'aus'
  /** Sprüche und Erklärungen von selbst vorlesen */
  coachVoice: boolean
  /** So viele eigene Fehler je Runde, 0 = alle */
  mistakeRound: 5 | 10 | 20 | 0
  /** Hinweis auf die Eröffnungsstatistik ausgeblendet */
  explorerHintOff: boolean
  lastBackup: number
  installedAt: number
  backupSnooze: number
  autoAnalyse: boolean
}

export const DEFAULTS: Settings = {
  theme: 'auto',
  board: 'schiefer',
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
  coachVoice: false,
  mistakeRound: 10,
  explorerHintOff: false,
  lastBackup: 0,
  installedAt: 0,
  backupSnooze: 0,
  autoAnalyse: true,
}

export async function getSettings(): Promise<Settings> {
  const row = await db.kv.get('settings')
  return { ...DEFAULTS, ...((row?.value as Partial<Settings>) ?? {}) }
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
