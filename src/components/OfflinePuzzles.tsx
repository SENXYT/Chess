import { useEffect, useState } from 'react'
import { prefetchPuzzles, storedPuzzles } from '../lib/puzzles'
import { Button, Note } from './ui'

export function OfflinePuzzles() {
  const [st, setSt] = useState<{ stored: number; total: number; count: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const refresh = () => storedPuzzles().then(setSt).catch(() => setSt(null))
  useEffect(() => void refresh(), [])
  const all = !!st && st.stored >= st.total
  const load = async () => {
    setBusy(true)
    setError(false)
    try {
      await prefetchPuzzles()
    } catch {
      setError(true)
    }
    await refresh()
    setBusy(false)
  }
  return (
    <div className="space-y-3">
      <p className="text-muted">Training, Eröffnungen und Computergegner laufen ohne Internet. Aufgaben rund um deine Stärke speichert die App von allein.</p>
      {st ? <p>{all ? `✓ Alle ${st.count.toLocaleString('de-DE')} Aufgaben sind auf dem Gerät.` : `${st.stored} von ${st.total} Aufgabenpaketen sind auf dem Gerät.`}</p> : <p className="text-muted">Der Aufgabenbestand ist gerade nicht erreichbar.</p>}
      {st && !all && <Button disabled={busy} onClick={() => void load()}>{busy ? 'Wird geladen …' : 'Alle Aufgaben speichern'}</Button>}
      {error && <Note tone="bad" title="Laden abgebrochen">Prüfe die Internetverbindung und versuche es noch einmal.</Note>}
    </div>
  )
}
