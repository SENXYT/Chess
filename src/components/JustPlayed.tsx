import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { queueGames } from '../lib/analysis'
import { checkGames } from '../lib/autoload'
import { importPgnText } from '../lib/import'
import { useSettings } from '../lib/settings'
import { CheckedLine } from './AutoLoad'
import { Button, Fold, LinkButton, Note } from './ui'

/** Gerade woanders gespielt: gleich nachsehen, oder die kopierte Partie ohne Warten einfügen und auswerten. */
export function JustPlayed() {
  const s = useSettings()
  const nav = useNavigate()
  const [busy, setBusy] = useState<'suchen' | 'einfügen' | null>(null)
  const [error, setError] = useState('')
  if (!s) return null
  const names = !!(s.lichessUser || s.chesscomUser)
  const look = async () => {
    setError('')
    setBusy('suchen')
    await checkGames(true)
    setBusy(null)
  }
  const paste = async () => {
    setError('')
    setBusy('einfügen')
    try {
      let text: string
      try {
        text = (await navigator.clipboard.readText()).trim()
      } catch {
        throw new Error('Der Browser hat das Einfügen nicht erlaubt. Tippe noch einmal und dann auf „Einsetzen“.')
      }
      if (!/\b1\.\s*\S/.test(text)) throw new Error(/^https?:\/\/\S+$/.test(text) ? 'Kopiert ist nur der Link. Gebraucht wird die Partie selbst, dort heißt sie „PGN“.' : 'Es ist noch keine Partie kopiert. Wie das geht, steht unten.')
      const { ids } = await importPgnText(text, [s.chesscomUser, s.lichessUser].find((n) => n && text.toLowerCase().includes(`"${n.toLowerCase()}"`)) ?? '', true)
      if (!ids[0]) throw new Error('Diese Partie hattest du gelöscht, oder sie ist zu kurz.')
      await queueGames(ids)
      nav(`/partien/${encodeURIComponent(ids[0])}`)
    } catch (e) {
      setError((e as Error).message)
    }
    setBusy(null)
  }
  return (
    <section aria-label="Gerade gespielt?" className="border-t border-line pt-4">
      <h2 className="text-lg font-semibold">Gerade gespielt?</h2>
      {names
        ? <p className="mt-0.5 text-muted">Die App sucht von allein.{s.chesscomUser && ' Bei Chess.com kann es ein paar Minuten dauern. Sofort geht es mit Kopieren und Einfügen.'}</p>
        : <p className="mt-0.5 text-muted">Trag deinen Namen ein, dann kommen neue Partien von allein.</p>}
      {s.chesscomUser && <CheckedLine site="chesscom" user={s.chesscomUser} />}
      {s.lichessUser && <CheckedLine site="lichess" user={s.lichessUser} />}
      <div className="mb-4 mt-3 flex flex-wrap gap-2 *:px-3!">
        {names ? <Button disabled={busy !== null} onClick={() => void look()}>{busy === 'suchen' ? 'Sucht …' : 'Jetzt suchen'}</Button> : <LinkButton to="/einstellungen">Namen eintragen</LinkButton>}
        <Button disabled={busy !== null} onClick={() => void paste()}>Kopierte Partie einfügen</Button>
      </div>
      {error && <div className="mb-4"><Note tone="warn" title="Das hat nicht geklappt">{error}</Note></div>}
      <Fold title="So kopierst du eine Partie">
        <ol className="list-decimal space-y-1 pl-5">
          <li>Öffne die Partie bei Chess.com in der Analyse.</li>
          <li>Tippe auf „Optionen“, „Teilen“ und dann auf „Kopieren“.</li>
          <li>Tippe hier auf „Kopierte Partie einfügen“.</li>
        </ol>
      </Fold>
    </section>
  )
}
