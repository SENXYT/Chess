import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AutoLoadForm } from '../components/AutoLoad'
import { Board } from '../components/Board'
import { CoachPicker } from '../components/Coach'
import { syncText } from '../components/KontoStatus'
import { OfflinePuzzles } from '../components/OfflinePuzzles'
import { Button, inputCls, LinkButton, Loading, Note, Page, Panel, Segmented, Toggle, type Tone } from '../components/ui'
import { importAll, saveBackupFile } from '../lib/backup'
import { kontoEnabled, useKonto } from '../lib/konto'
import { saveSettings, useSettings } from '../lib/settings'
import { hush } from '../lib/stimme'
import { formatDate } from '../lib/time'

const DEMO = 'r1bqkbnr/pppp1ppp/2n5/8/3pP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4'

/** Fragt die Statistik der Grundstellung ab: Nimmt Lichess den Schlüssel an? */
function KeyCheck({ value }: { value: string }) {
  const [r, setR] = useState<{ tone: Tone; title: string } | 'busy' | null>(null)
  useEffect(() => setR(null), [value])
  const run = async () => {
    setR('busy')
    try {
      const res = await fetch('https://explorer.lichess.ovh/lichess?moves=1&topGames=0&recentGames=0', { headers: { Authorization: `Bearer ${value}` } })
      setR(res.ok ? { tone: 'good', title: 'Der Schlüssel funktioniert' } : res.status === 401 ? { tone: 'bad', title: 'Lichess nimmt den Schlüssel nicht an' } : { tone: 'warn', title: `Lichess meldet einen Fehler (${res.status})` })
    } catch {
      setR({ tone: 'warn', title: 'Lichess ist gerade nicht erreichbar' })
    }
  }
  if (!value) return null
  return (
    <div className="mt-3 space-y-2">
      <Button disabled={r === 'busy'} onClick={() => void run()}>{r === 'busy' ? 'Wird geprüft …' : 'Schlüssel prüfen'}</Button>
      {r && r !== 'busy' && <Note tone={r.tone} title={r.title} />}
    </div>
  )
}

export default function SettingsPage() {
  const [params] = useSearchParams()
  const jumped = useRef(false)
  const s = useSettings()
  const k = useKonto()
  const signedIn = k.status === 'angemeldet'
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ tone: Tone; title: string; text?: string } | null>(null)
  const [pendingImport, setPendingImport] = useState<string | null>(null)
  if (!s) return <Loading />

  return (
    <Page title="Einstellungen" back="/ich">
      <div className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-2">
        {kontoEnabled && (
          <Panel title="Konto" className="lg:col-span-2">
            <p className="mb-3 text-muted">{signedIn ? <><b className="break-words text-ink">{k.email}</b><br />{syncText(k)}</> : 'Speichere Fortschritt und Partien im Internet und übe auf mehreren Geräten mit demselben Stand.'}</p>
            <LinkButton to="/konto" variant={signedIn ? 'secondary' : 'primary'}>{signedIn ? 'Konto verwalten' : 'Konto anlegen oder anmelden'}</LinkButton>
          </Panel>
        )}
        <Panel title="Partien automatisch laden">
          <AutoLoadForm />
        </Panel>

        <Panel title="Training">
          <p className="mb-2 font-semibold">Zeit pro Tag</p>
          <Segmented label="Zeit pro Tag" value={s.minutes} onChange={(minutes) => void saveSettings({ minutes })} options={([10, 20, 40, 60] as const).map((v) => ({ value: v, label: `${v} Min.` }))} />
          <p className="mb-2 mt-4 font-semibold">Spielstil</p>
          <Segmented label="Spielstil" value={s.style} onChange={(style) => void saveSettings({ style })} options={[{ value: 'ruhig', label: 'Ruhig' }, { value: 'gemischt', label: 'Gemischt' }, { value: 'angriff', label: 'Angriff' }]} />
          <div className="mt-3">
            <Toggle label="Vor Patzern warnen" hint="In Partien gegen den Computer." checked={s.coach} onChange={(coach) => void saveSettings({ coach })} />
            <Toggle label="Ziel der Aufgabe nennen" hint="Zum Beispiel „Setze in zwei Zügen matt“." checked={s.puzzleGoals} onChange={(puzzleGoals) => void saveSettings({ puzzleGoals })} />
            <Toggle label="Neue Partien gleich analysieren" checked={s.autoAnalyse} onChange={(autoAnalyse) => void saveSettings({ autoAnalyse })} />
          </div>
        </Panel>

        <Panel title="Dein Coach">
          <CoachPicker />
        </Panel>

        <Panel title="Ton">
          {s.coachId !== 'aus' && (
            <>
              <p className="mb-2 font-semibold">Stimme des Coaches</p>
              <Segmented label="Stimme des Coaches" value={s.voice} onChange={(voice) => { hush(); void saveSettings({ voice }) }} options={[{ value: 'immer', label: 'Sofort' }, { value: 'tippen', label: 'Erst auf Tippen' }, { value: 'aus', label: 'Aus' }]} />
              <p className="mb-3 mt-2 text-sm text-muted">{{ immer: 'Der Coach spricht von selbst.', tippen: 'Du hörst den Coach nur, wenn du auf den Lautsprecher tippst.', aus: 'Der Coach schreibt nur.' }[s.voice]}</p>
            </>
          )}
          <Toggle label="Töne beim Ziehen" hint="Auch für richtig und falsch." checked={s.sound} onChange={(sound) => void saveSettings({ sound })} />
        </Panel>

        <Panel title="Aussehen">
          <div className="space-y-3">
            <Segmented label="Helligkeit" value={s.theme} onChange={(theme) => void saveSettings({ theme })} options={[{ value: 'auto', label: 'Automatisch' }, { value: 'light', label: 'Hell' }, { value: 'dark', label: 'Dunkel' }]} />
            <Segmented label="Brettfarbe" value={s.board} onChange={(board) => void saveSettings({ board })} options={[{ value: 'holz', label: 'Holz' }, { value: 'schiefer', label: 'Schiefer' }, { value: 'salbei', label: 'Salbei' }, { value: 'kontrast', label: 'Kontrast' }]} />
            <Segmented label="Figuren" value={s.pieces} onChange={(pieces) => void saveSettings({ pieces })} options={[{ value: 'cburnett', label: 'Klassisch' }, { value: 'linie', label: 'Linie' }]} />
            <div className="mx-auto max-w-64 overflow-hidden rounded-lg">
              <Board fen={DEMO} orientation="w" label="Vorschau" />
            </div>
          </div>
        </Panel>

        <Panel title="Sicherung">
          <p className="mb-3 text-muted">{signedIn ? 'Dein Stand liegt auch im Konto. Eine Datei ist eine zusätzliche Kopie.' : 'Alle Daten liegen nur auf diesem Gerät. Speichere ab und zu eine Sicherung, zum Beispiel in deiner Cloud.'}</p>
          <p className="mb-3">{s.lastBackup ? `Letzte Sicherung: ${formatDate(s.lastBackup)}` : 'Noch keine Sicherung gespeichert.'}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void saveBackupFile().then(() => setMsg({ tone: 'good', title: 'Sicherung gespeichert' }))}>Sicherung speichern</Button>
            <Button onClick={() => file.current?.click()}>Sicherung laden</Button>
          </div>
          <input
            ref={file}
            type="file"
            accept="application/json,.json"
            className="hidden"
            aria-label="Sicherungsdatei"
            onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (f) setPendingImport(await f.text())
            }}
          />
          {pendingImport && (
            <div className="mt-3 space-y-2">
              <Note tone="warn" title={signedIn ? 'Alle Daten hier und im Konto werden ersetzt' : 'Alle Daten auf diesem Gerät werden ersetzt'}>Der jetzige Stand geht dabei verloren.</Note>
              <div className="flex gap-2">
                <Button
                  variant="danger"
                  onClick={() => {
                    const text = pendingImport
                    setPendingImport(null)
                    importAll(text)
                      .then(() => setMsg({ tone: 'good', title: 'Sicherung geladen' }))
                      .catch((err: Error) => setMsg({ tone: 'bad', title: 'Laden fehlgeschlagen', text: err.message }))
                  }}
                >
                  Ersetzen
                </Button>
                <Button onClick={() => setPendingImport(null)}>Abbrechen</Button>
              </div>
            </div>
          )}
          {msg && <div className="mt-3"><Note tone={msg.tone} title={msg.title}>{msg.text}</Note></div>}
        </Panel>

        <div className="scroll-mt-4" ref={(el) => { if (el && params.get('zu') === 'lichess' && !jumped.current) { jumped.current = true; el.scrollIntoView() } }}>
        <Panel title="Eröffnungsstatistik von Lichess">
          <p className="mb-3 text-muted">Freiwillig: Zeigt auf dem Analysebrett, wie oft andere Spieler welchen Zug spielen. Lichess verlangt dafür einen persönlichen Schlüssel. Alles andere in der App geht auch ohne.</p>
          <label className="block">
            <span className="font-semibold">Lichess-Schlüssel</span>
            <input type="password" autoComplete="off" className={inputCls} defaultValue={s.explorerToken} onChange={(e) => void saveSettings({ explorerToken: e.target.value.trim() })} placeholder="lip_…" />
          </label>
          <ol className="mt-3 list-decimal space-y-1 pl-5">
            <li><a className="font-semibold text-accent underline" href="https://lichess.org/account/oauth/token/create?description=Schach-Trainer" target="_blank" rel="noreferrer">Diese Seite bei Lichess öffnen</a> und dort anmelden.</li>
            <li><b>Nichts ankreuzen.</b> Je weniger der Schlüssel darf, desto sicherer ist er.</li>
            <li>Ganz unten auf den Knopf zum Erstellen drücken.</li>
            <li>Den Schlüssel kopieren (er beginnt mit „lip_“) und oben einfügen. Lichess zeigt ihn nur einmal.</li>
          </ol>
          <p className="mt-2 text-sm text-muted">Er bleibt auf diesem Gerät, steckt aber auch in deiner Sicherungsdatei. Gib ihn niemandem weiter.</p>
          <KeyCheck value={s.explorerToken} />
        </Panel>
        </div>

        <Panel title="Ohne Internet">
          <OfflinePuzzles />
        </Panel>

        <Panel title="Über diese App">
          <p className="text-muted">
            Freie Software unter der GPL 3.0. Enthält Stockfish 19 (GPL 3.0), das Brett Chessground von Lichess (GPL 3.0), die Figuren „Klassisch“ von Colin M. L. Burnett (GPL) und den eigenen Satz „Linie“. Aufgaben und Eröffnungsnamen stammen von Lichess (CC0).
          </p>
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            <a className="font-semibold text-accent underline" href="./LICENSES.txt" target="_blank" rel="noreferrer">Alle Lizenzhinweise</a>
            <a className="font-semibold text-accent underline" href="./engine/LICENSE.txt" target="_blank" rel="noreferrer">GPL 3.0 (Text)</a>
            <a className="font-semibold text-accent underline" href="https://github.com/senxyt/chess" target="_blank" rel="noreferrer">Quelltext</a>
          </p>
        </Panel>
      </div>
    </Page>
  )
}
