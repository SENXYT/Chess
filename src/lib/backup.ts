import { dataTables, db, type TrainerDb } from './db'
import { saveSettings, type Settings } from './settings'

const FORMAT = 'schach-trainer-backup'
export interface BackupFile { format: string; version: number; exportedAt: string; tables: Record<string, unknown[]> }

export async function exportAll(d: TrainerDb = db, now = Date.now()): Promise<BackupFile> {
  const tables: Record<string, unknown[]> = {}
  await d.transaction('r', dataTables(d), async () => {
    for (const t of dataTables(d)) tables[t.name] = await t.toArray()
  })
  return { format: FORMAT, version: d.verno, exportedAt: new Date(now).toISOString(), tables }
}

/** JSON kennt keine Datumsobjekte; FSRS-Karten enthalten aber welche. */
export function reviveDates(rows: unknown[]): unknown[] {
  return rows.map((r) => {
    const row = r as { fsrs?: { due?: unknown; last_review?: unknown } }
    if (!row.fsrs) return r
    const f = row.fsrs
    return {
      ...row,
      fsrs: {
        ...f,
        due: new Date(f.due as string),
        ...(f.last_review ? { last_review: new Date(f.last_review as string) } : {}),
      },
    }
  })
}

/** Ersetzt alle Daten. Bei einem Fehler bleibt der alte Stand unverändert (eine Transaktion). */
export async function importAll(text: string, d: TrainerDb = db): Promise<void> {
  let file: BackupFile
  try {
    file = JSON.parse(text) as BackupFile
  } catch {
    throw new Error('Die Datei ist kein gültiges JSON.')
  }
  if (file?.format !== FORMAT || typeof file.tables !== 'object' || file.tables === null) throw new Error('Das ist keine Sicherung aus dieser App.')
  if (file.version > d.verno) throw new Error('Die Sicherung stammt aus einer neueren App-Version. Lade die App neu und versuche es noch einmal.')
  await d.transaction('rw', dataTables(d), async () => {
    for (const t of dataTables(d)) {
      await t.clear()
      const rows = file.tables[t.name]
      if (Array.isArray(rows)) await t.bulkPut(reviveDates(rows) as never[])
    }
  })
}

export function download(name: string, content: string, type = 'application/json') {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

export async function saveBackupFile() {
  const now = Date.now()
  const data = await exportAll(db, now)
  download(`schach-trainer-${data.exportedAt.slice(0, 10)}.json`, JSON.stringify(data))
  // Erst die Datei, dann der Vermerk: Ist der Speicher voll, geht nur der Vermerk schief.
  await saveSettings({ lastBackup: now })
}

const DAY = 86_400_000
/** Nach 14 Tagen ohne Sicherung erinnern, höchstens alle 7 Tage. */
export function backupDue(s: Pick<Settings, 'lastBackup' | 'installedAt' | 'backupSnooze'>, now: number): boolean {
  const since = Math.max(s.lastBackup, s.installedAt)
  return since > 0 && now - since > 14 * DAY && now - s.backupSnooze > 7 * DAY
}
