import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PuzzleSolve } from '../components/PuzzleSolve'
import { Button, Loading, Note } from '../components/ui'
import type { Puzzle } from '../lib/db'
import { findPuzzles, recentIds, recordAttempt } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import { useSettings } from '../lib/settings'

const PENALTY = 15
const LIVES = 3

/** Beginnt leicht und wird mit jeder gelösten Aufgabe schwerer. Raten lohnt nicht: Fehler kosten Zeit und nach drei ist Schluss. */
export default function TimedTactics() {
  const [params] = useSearchParams()
  const min = params.get('min') === '5' ? 5 : 3
  const nav = useNavigate()
  const s = useSettings()
  const [list, setList] = useState<Puzzle[] | null>(null)
  const [error, setError] = useState('')
  const [i, setI] = useState(0)
  const [end, setEnd] = useState(() => 0)
  const [left, setLeft] = useState(min * 60)
  const [score, setScore] = useState(0)
  const [wrong, setWrong] = useState(0)
  const over = end > 0 && (left <= 0 || wrong >= LIVES || (list !== null && i >= list.length))
  const overRef = useRef(false)
  overRef.current = over

  useEffect(() => {
    if (!s) return
    void (async () => {
      try {
        const { rating } = await currentRating(s.startRating)
        const seen = await recentIds()
        const out: Puzzle[] = []
        for (let step = 0; step < 6; step++) {
          const got = await findPuzzles({ rating: Math.max(420, rating - 250) + step * 110, count: 10, exclude: seen })
          got.forEach((p) => seen.add(p.id))
          out.push(...got.sort((a, b) => a.rating - b.rating))
        }
        setList(out)
        setEnd(Date.now() + min * 60_000)
      } catch (e) {
        setError((e as Error).message)
      }
    })()
  }, [s === undefined])

  useEffect(() => {
    if (!end || over) return
    const t = setInterval(() => setLeft(Math.max(0, Math.ceil((end - Date.now()) / 1000))), 200)
    return () => clearInterval(t)
  }, [end, over])

  if (error) return <div className="space-y-3 p-4"><Note tone="warn" title="Aufgaben nicht verfügbar">{error}</Note><Button onClick={() => nav('/taktik')}>Zurück</Button></div>
  if (!list || !end) return <Loading text="Aufgaben werden ausgesucht …" />
  if (over)
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-3xl font-bold">{score} {score === 1 ? 'Aufgabe' : 'Aufgaben'} gelöst</h1>
        <p className="text-muted">
          {wrong >= LIVES ? 'Drei Fehler, damit ist die Runde vorbei.' : 'Die Zeit ist um.'} {wrong > 0 && `${wrong === 1 ? 'Der Fehler kommt' : `Die ${wrong} Fehler kommen`} morgen zur Wiederholung.`} Deine Taktikwertung bleibt im Zeitmodus unverändert.
        </p>
        <Button variant="primary" onClick={() => nav('/taktik')}>Fertig</Button>
      </div>
    )
  const p = list[i]!
  return (
    <PuzzleSolve
      key={p.id}
      puzzle={p}
      quick
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={() => nav('/taktik')}>✕</Button>
          <p className="flex-1 text-2xl font-bold tabular-nums" role="timer">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p>
          <p className="font-semibold">✓ {score}</p>
          <p className="ml-3 font-semibold">✕ {wrong} / {LIVES}</p>
        </>
      }
      reason={`Jeder Fehler kostet ${PENALTY} Sekunden. Erst rechnen, dann ziehen.`}
      onResult={(r) => {
        if (r.correct) setScore((x) => x + 1)
        else {
          setWrong((x) => x + 1)
          setEnd((x) => x - PENALTY * 1000)
        }
        void recordAttempt(p, { ...r, mode: 'timed' })
      }}
      onNext={() => {
        if (!overRef.current) setI((x) => x + 1)
      }}
    />
  )
}
