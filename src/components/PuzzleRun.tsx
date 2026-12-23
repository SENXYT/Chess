import { useEffect, useRef, useState } from 'react'
import type { AttemptMode, Puzzle } from '../lib/db'
import { recordAttempt } from '../lib/puzzles'
import { PuzzleSolve } from './PuzzleSolve'
import { CoachSays } from './Coach'
import { Bar, Button, Loading, Note } from './ui'

export interface RunSummary { solved: number; total: number }

interface Props {
  load: () => Promise<Puzzle[]>
  mode: AttemptMode
  title: string
  reason?: string
  onDone: (s: RunSummary) => void
  onExit: () => void
  /** Nach jeder gewerteten Aufgabe (für das Fortsetzen im Tagesplan) */
  onItem?: () => void
  /** Im Tagesplan: Block auslassen, wenn Aufgaben fehlen */
  onSkip?: () => void
}

/** Spielt eine Liste von Aufgaben durch. Nicht gelöste kommen am Ende noch einmal (ohne Wertung). */
export function PuzzleRun({ load, mode, title, reason, onDone, onExit, onItem, onSkip }: Props) {
  const [queue, setQueue] = useState<{ p: Puzzle; again: boolean }[] | null>(null)
  const [i, setI] = useState(0)
  const [error, setError] = useState('')
  const stats = useRef({ solved: 0, total: 0 })
  const missed = useRef<Puzzle[]>([])
  useEffect(() => {
    let live = true
    load()
      .then((l) => {
        if (!live) return
        stats.current.total = l.length
        setQueue(l.map((p) => ({ p, again: false })))
      })
      .catch((e: Error) => live && setError(e.message))
    return () => {
      live = false
    }
  }, [])

  if (error)
    return (
      <div className="space-y-3 p-4">
        <Note tone="warn" title="Aufgaben nicht verfügbar">{error}</Note>
        <div className="flex gap-2">
          {onSkip && <Button variant="primary" onClick={onSkip}>Diesen Block auslassen</Button>}
          <Button onClick={onExit}>Zurück</Button>
        </div>
      </div>
    )
  if (!queue) return <Loading text="Aufgaben werden ausgesucht …" />
  if (!queue.length)
    return (
      <div className="space-y-3 p-4">
        <Note tone="info" title="Keine passenden Aufgaben gefunden">Wähle ein anderes Motiv oder versuche es später noch einmal.</Note>
        <Button variant="primary" onClick={() => onDone(stats.current)}>Weiter</Button>
      </div>
    )
  const item = queue[i]!
  const next = () => {
    if (i + 1 < queue.length) return setI(i + 1)
    if (missed.current.length) {
      setQueue([...queue, ...missed.current.map((p) => ({ p, again: true }))])
      missed.current = []
      return setI(i + 1)
    }
    onDone(stats.current)
  }
  return (
    <PuzzleSolve
      key={i}
      puzzle={item.p}
      reason={item.again ? 'Noch einmal: Diese Aufgabe hat vorhin nicht geklappt.' : reason}
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={onExit}>✕</Button>
          <div className="flex-1">
            <p className="text-sm font-semibold">{title}<span className="float-right tabular-nums text-muted">{i + 1} / {queue.length}</span></p>
            <Bar label="Fortschritt" value={i / queue.length} />
          </div>
        </>
      }
      onNext={next}
      onResult={(r) => {
        const clean = r.correct && r.hints < 2
        if (item.again) return
        if (clean) stats.current.solved++
        else missed.current.push(item.p)
        onItem?.()
        return recordAttempt(item.p, { ...r, mode })
      }}
    />
  )
}

export function RunResult({ s, onAgain, onExit }: { s: RunSummary; onAgain?: () => void; onExit: () => void }) {
  return (
    <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
      <h1 className="text-4xl font-extrabold">{s.solved} von {s.total} gelöst</h1>
      {s.total > 0 && <CoachSays line={s.solved * 2 >= s.total ? 'richtig' : 'verlorenRunde'} seed={`${s.solved}/${s.total}`} mood={s.solved * 2 >= s.total ? 'froh' : 'normal'} />}
      <p className="text-muted">
        {s.solved === s.total ? 'Alles richtig. Die nächsten Aufgaben werden etwas schwerer.' : `${s.total - s.solved === 1 ? 'Eine Aufgabe kommt' : `${s.total - s.solved} Aufgaben kommen`} morgen zur Wiederholung zurück.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {onAgain && <Button variant="primary" className="flex-1" onClick={onAgain}>Weiter üben</Button>}
        <Button className="flex-1" onClick={onExit}>Fertig</Button>
      </div>
    </div>
  )
}
