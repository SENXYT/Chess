import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { PuzzleSolve } from '../components/PuzzleSolve'
import { Button, inputCls, LinkButton, Loading, Note, RunTop, Segmented } from '../components/ui'
import { LEVELS } from '../lib/bot'
import { db, type Puzzle } from '../lib/db'
import { kontoEnabled } from '../lib/konto'
import { estimateRating, nextTarget, PLACEMENT_COUNT } from '../lib/placement'
import { findPuzzles, prefetchPuzzles, recordAttempt } from '../lib/puzzles'
import { getSettings, saveSettings, useSettings, type Settings } from '../lib/settings'

const loadAnswers = async () => (await db.attempts.where('mode').equals('placement').sortBy('at')).map((a) => ({ id: a.puzzleId, rating: a.rating, correct: a.correct && a.hints === 0 }))

/** Erster Start: kurze Fragen, dann 15 Aufgaben mit steigender Schwierigkeit. */
export default function Start() {
  const s = useSettings()
  const nav = useNavigate()
  const [step, setStep] = useState<'fragen' | 'aufgaben' | 'fertig' | null>(null)
  const [rating, setRating] = useState<string | null>(null)
  const [result, setResult] = useState(0)
  const n = useLiveQuery(() => db.attempts.where('mode').equals('placement').count(), [])
  if (!s || n === undefined) return <Loading />
  if (s.onboarded && step === null) return <Navigate to="/" replace />
  // Begonnene Einstufung nach dem Neuladen fortsetzen
  const at = step ?? (n > 0 ? 'aufgaben' : 'fragen')
  const elo = Math.round(Number(rating ?? s.startRating))
  const valid = elo >= 100 && elo <= 2500

  const finish = async (r: { rating: number; rd: number } | null) => {
    setStep('fertig')
    const { startRating } = await getSettings() // frisch: `s` kann noch der Wert vor der Eingabe sein
    const val = r ?? { rating: startRating, rd: 200 }
    setResult(val.rating)
    await db.ratings.add({ at: Date.now(), ...val })
    // Gegner knapp auf dem eigenen Niveau vorschlagen
    const level = [...LEVELS].filter((l) => l.elo <= 1700).sort((a, b) => Math.abs(a.elo - startRating) - Math.abs(b.elo - startRating))[0]!
    await saveSettings({ onboarded: true, botLevel: level.elo })
    void prefetchPuzzles(val.rating).catch(() => {}) // offline: wird beim nächsten Start nachgeholt
  }

  if (at === 'aufgaben') return <Placement start={s.startRating} onDone={(r) => void finish(r)} />
  if (at === 'fertig')
    return (
      <Box title="Alles bereit">
        <p className="text-lg">Deine Taktikwertung startet bei <b className="tabular-nums">{result}</b>.</p>
        <p className="text-muted">Sie gilt nur für Aufgaben hier in der App und passt sich mit jeder Aufgabe an. Mit Wertungen auf Lichess oder Chess.com ist sie nicht direkt vergleichbar.</p>
        <Button variant="primary" disabled={!s.onboarded} onClick={() => nav('/', { replace: true })}>Zum heutigen Training</Button>
      </Box>
    )
  return (
    <Box title="Willkommen beim Schach-Trainer">
      <p className="text-muted">Drei kurze Fragen, dann {PLACEMENT_COUNT} Aufgaben. Danach stellt dir die App jeden Tag dein Training zusammen.</p>
      {kontoEnabled && <LinkButton to="/konto">Ich habe schon ein Konto</LinkButton>}
      <label className="block">
        <span className="font-semibold">Deine ungefähre Wertung (Elo)</span>
        <input type="number" inputMode="numeric" min={100} max={2500} className={inputCls} value={rating ?? String(s.startRating)} onChange={(e) => setRating(e.target.value)} />
        <span className="text-sm text-muted">Nicht sicher? Lass 500 stehen.</span>
      </label>
      {!valid && <Note tone="bad" title="Bitte gib eine Zahl zwischen 100 und 2500 ein" />}
      <div>
        <p className="mb-1 font-semibold">Wie spielst du am liebsten?</p>
        <Segmented<Settings['style']> label="Spielstil" value={s.style} onChange={(style) => void saveSettings({ style })} options={[{ value: 'ruhig', label: 'Ruhig' }, { value: 'gemischt', label: 'Gemischt' }, { value: 'angriff', label: 'Angriff' }]} />
        <p className="mt-1 text-sm text-muted">Das bestimmt, mit welcher Eröffnung du anfängst.</p>
      </div>
      <div>
        <p className="mb-1 font-semibold">Zeit pro Tag</p>
        <Segmented label="Zeit pro Tag" value={s.minutes} onChange={(minutes) => void saveSettings({ minutes })} options={([10, 20, 40, 60] as const).map((v) => ({ value: v, label: `${v} Min.` }))} />
      </div>
      <Button variant="primary" disabled={!valid} onClick={() => void saveSettings({ startRating: elo }).then(() => setStep('aufgaben'))}>Aufgaben starten</Button>
      <Button variant="ghost" disabled={!valid} onClick={() => void saveSettings({ startRating: elo }).then(() => finish({ rating: elo, rd: 200 }))}>Ohne Aufgaben beginnen</Button>
    </Box>
  )
}

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return <div className="mx-auto flex min-h-[80dvh] max-w-md flex-col justify-center gap-5 p-6"><h1 className="text-4xl font-bold leading-tight">{title}</h1>{children}</div>
}

function Placement({ start, onDone }: { start: number; onDone: (r: { rating: number; rd: number } | null) => void }) {
  const [cur, setCur] = useState<{ p: Puzzle; n: number } | null>(null)
  const [error, setError] = useState('')
  const load = async () => {
    setError('')
    const answers = await loadAnswers()
    if (answers.length >= PLACEMENT_COUNT) return onDone(estimateRating(start, answers))
    try {
      const [p] = await findPuzzles({ rating: nextTarget(answers), count: 1, exclude: new Set(answers.map((a) => a.id)) })
      if (!p) throw new Error('Es wurden keine Aufgaben gefunden.')
      setCur({ p, n: answers.length })
    } catch (e) {
      setError((e as Error).message)
    }
  }
  useEffect(() => void load(), [])
  if (error)
    return (
      <Box title="Einstufung nicht möglich">
        <Note tone="warn" title="Aufgaben nicht verfügbar">{error}</Note>
        <Button variant="primary" onClick={() => void load()}>Noch einmal versuchen</Button>
        <Button onClick={() => onDone(null)}>Mit {start} beginnen</Button>
      </Box>
    )
  if (!cur) return <Loading text="Aufgaben werden ausgesucht …" />
  return (
    <PuzzleSolve
      key={cur.p.id}
      puzzle={cur.p}
      reason={cur.n === 0 ? 'Es beginnt sehr leicht und wird langsam schwerer. Fehler sind hier nicht schlimm.' : 'Lass dir Zeit. Was du nicht findest, zeigt die App dir.'}
      top={
        <RunTop title="Fortschritt der Einstufung" i={cur.n} total={PLACEMENT_COUNT} onExit={() => void loadAnswers().then((a) => onDone(a.length ? estimateRating(start, a) : null))} />
      }
      onResult={async (r) => { await recordAttempt(cur.p, { ...r, mode: 'placement' }) }}
      onNext={() => void load()}
    />
  )
}
