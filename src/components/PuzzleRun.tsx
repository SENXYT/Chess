import { useEffect, useRef, useState } from 'react'
import type { AttemptMode, Puzzle } from '../lib/db'
import { recordAttempt } from '../lib/puzzles'
import { PuzzleSolve } from './PuzzleSolve'
import { CoachSays } from './Coach'
import { Button, Finish, Loading, Note, RunTop } from './ui'

export interface RunSummary { solved: number; total: number; /** Patzer-Check: Fragen zum Antippen neben dem Zug */ asked?: { right: number; total: number } }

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

/** Spielt eine Liste von Aufgaben durch. Nicht gelöste kommen erst Tage später wieder, nicht in derselben Runde: Da kennt man die Lösung noch. */
export function PuzzleRun({ load, mode, title, reason, onDone, onExit, onItem, onSkip }: Props) {
  const [queue, setQueue] = useState<Puzzle[] | null>(null)
  const [i, setI] = useState(0)
  const [error, setError] = useState('')
  const stats = useRef({ solved: 0, total: 0 })
  useEffect(() => {
    let live = true
    load()
      .then((l) => {
        if (!live) return
        stats.current.total = l.length
        setQueue(l)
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
        <Button variant="primary" onClick={onSkip ?? onExit}>{onSkip ? 'Weiter' : 'Zurück'}</Button>
      </div>
    )
  const p = queue[i]!
  return (
    <PuzzleSolve
      key={i}
      puzzle={p}
      reason={reason}
      top={
        <RunTop title={title} i={i} total={queue.length} onExit={onExit} />
      }
      onNext={() => (i + 1 < queue.length ? setI(i + 1) : onDone(stats.current))}
      onResult={(r) => {
        if (r.correct && r.hints < 2) stats.current.solved++
        onItem?.()
        return recordAttempt(p, { ...r, mode })
      }}
    />
  )
}

export function RunResult({ s, rated = true, onAgain, onExit }: { s: RunSummary; /** Ändert die Runde die Wertung? */ rated?: boolean; onAgain?: () => void; onExit: () => void }) {
  return (
    <Finish title={s.asked ? `${s.solved} von ${s.total} Zügen gefunden` : `${s.solved} von ${s.total} gelöst`}>
      {s.total > 0 && <CoachSays line={s.solved * 2 >= s.total ? 'richtig' : 'verlorenRunde'} seed={`${s.solved}/${s.total}`} mood={s.solved * 2 >= s.total ? 'froh' : 'normal'} />}
      {s.asked && <p className="text-lg">Dazu <b>{s.asked.right} von {s.asked.total}</b> Fragen richtig.</p>}
      <p className="text-muted">
        {s.asked && s.asked.right < s.asked.total && s.solved === s.total ? 'Nimm dir für die ersten beiden Fragen Zeit. Sie verhindern die meisten Patzer.' : s.solved === s.total ? rated ? 'Alles richtig. Die nächsten Aufgaben werden etwas schwerer.' : 'Alles richtig.' : `${s.total - s.solved === 1 ? 'Eine Aufgabe kommt' : `${s.total - s.solved} Aufgaben kommen`} in ein paar Tagen noch einmal.`}
      </p>
      <div className="flex flex-wrap gap-2">
        {onAgain && <Button variant="primary" className="flex-1" onClick={onAgain}>Weiter üben</Button>}
        <Button className="flex-1" onClick={onExit}>Fertig</Button>
      </div>
    </Finish>
  )
}
