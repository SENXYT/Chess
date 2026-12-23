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
