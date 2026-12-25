import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { mainTheme } from '../data/themes'
import { tryMove, type Move } from '../lib/chess'
import type { Puzzle } from '../lib/db'
import { explainGood } from '../lib/explain'
import { verdictText } from '../lib/judge'
import { puzzleGoal } from '../lib/comment'
import { isSolution, puzzleStart } from '../lib/puzzles'
import { useSettings } from '../lib/settings'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import { Board, type Arrow } from './Board'
import { CoachNote } from './Coach'
import { moveSide, Task } from './Task'
import { BoardLayout, Button } from './ui'
import { useKeys } from './useKeys'
import { useLinePlayer } from './LinePlayer'
import { useRefutation } from './useRefutation'

export interface PuzzleResult { correct: boolean; hints: number; ms: number }

interface Props {
  puzzle: Puzzle
  top: React.ReactNode
  /** Genau einmal: beim ersten Fehler oder beim Lösen */
  onResult: (r: PuzzleResult) => void | Promise<{ before: number; after: number } | void>
  onNext: () => void
  /** Zeitmodus: keine Hinweise, sofort weiter */
  quick?: boolean
  /** Text über dem Brettpanel, z. B. warum die Aufgabe dran ist */
  reason?: string
  nextLabel?: string
}

type Phase = 'intro' | 'solve' | 'wrong' | 'solved' | 'shown'

export function PuzzleSolve({ puzzle, top, onResult, onNext, quick, reason, nextLabel = 'Weiter' }: Props) {
  const start = useRef<Move>(puzzleStart(puzzle))
  const me = start.current.color === 'w' ? 'b' : 'w'
  const [phase, setPhase] = useState<Phase>('intro')
  const [pos, setPos] = useState<{ fen: string; last: [string, string] | null }>({ fen: puzzle.fen, last: null })
  const [idx, setIdx] = useState(1)
  const [hints, setHints] = useState(0)
  const [wrong, setWrong] = useState<Move | null>(null)
  const [delta, setDelta] = useState<number | null>(null)
  const goal = useSettings()?.puzzleGoals === false ? 'Finde den besten Zug' : puzzleGoal(puzzle)
  const reported = useRef(false)
  const t0 = useRef(0)
  const [fast, setFast] = useState(false)
  const ref = useRefutation(me)
  const player = useLinePlayer(me, phase)
  const timers = useRef<ReturnType<typeof setTimeout>[]>([])
  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms))

  useEffect(() => {
    const list = timers.current
    later(() => {
      const m = start.current
      setPos({ fen: m.after, last: [m.from, m.to] })
      setPhase('solve')
      play(m.captured ? 'capture' : 'move')
      t0.current = performance.now()
    }, quick ? 250 : 600)
    return () => {
      list.forEach(clearTimeout)
      list.length = 0
    }
  }, [])

  const report = (correct: boolean, h: number) => {
    if (reported.current) return
    reported.current = true
    const ms = performance.now() - t0.current
    if (!correct && ms < 5000) setFast(true)
    void Promise.resolve(onResult({ correct, hints: h, ms })).then((r) => {
      if (r && r.before !== r.after) setDelta(Math.round(r.after) - Math.round(r.before))
    })
  }

  const advance = (m: Move) => {
    setPos({ fen: m.after, last: [m.from, m.to] })
    if (idx + 1 >= puzzle.moves.length || m.san.endsWith('#')) {
      setPhase('solved')
      play('good')
      report(true, hints)
      if (quick) later(onNext, 350)
      return
    }
    setPhase('intro')
    later(() => {
      const r = tryMove(m.after, puzzle.moves[idx + 1]!)!
      setPos({ fen: r.after, last: [r.from, r.to] })
      play(r.captured ? 'capture' : 'move')
      setIdx(idx + 2)
      setPhase('solve')
    }, 350)
  }

  const onMove = (m: Move) => {
    if (isSolution(puzzle, idx, m)) return advance(m)
    play('bad')
    report(false, hints)
    setWrong(m)
    setPhase('wrong')
    if (quick) later(onNext, 900)
    else void ref.show(pos.fen, m)
  }

  const showSolution = () => {
    report(false, 3)
    let fen = pos.fen
    let i = idx
    setPhase('shown')
    const step = () => {
      const m = tryMove(fen, puzzle.moves[i]!)
      if (!m) return
      fen = m.after
      i++
      setPos({ fen, last: [m.from, m.to] })
      play(m.captured ? 'capture' : 'move')
      if (i < puzzle.moves.length) later(step, 900)
    }
    later(step, 300)
  }

  const hint = () => {
    const h = Math.min(3, hints + 1)
    setHints(h)
    if (h === 3) report(false, 3)
  }

  const retry = () => {
    ref.clear()
    setWrong(null)
    setPhase('solve')
  }

  const over = phase === 'solved' || phase === 'shown'
  useKeys({
    Enter: over ? onNext : phase === 'wrong' && !quick ? retry : undefined,
    Space: over ? onNext : undefined,
    h: phase === 'solve' && !quick && hints < 3 ? hint : undefined,
  })

  const sol = puzzle.moves[idx]!
  const theme = mainTheme(puzzle.themes)
  const arrows: Arrow[] = phase === 'solve' && hints >= 3 ? [{ from: sol.slice(0, 2), to: sol.slice(2, 4) }] : []
  const marks = phase === 'solve' && hints === 2 ? { [sol.slice(0, 2)]: 'hint' as const } : phase === 'wrong' && wrong ? { [wrong.to]: 'bad' as const } : undefined

  return (
    <BoardLayout
      top={top}
      task={
        <Task title={goal} say={quick ? undefined : `${goal}.`} flash={!quick && idx > 1 && phase !== 'wrong' && !over ? { tone: 'good', text: 'Richtig, weiter so.' } : undefined} side={phase === 'intro' ? { ...moveSide(me), text: 'Der Gegner zieht …' } : moveSide(me)}>
          {!quick && <p>{reason ?? 'Rechne in Ruhe. Tempo bringt keine Punkte.'}</p>}
        </Task>
      }
      board={
        <Board
          fen={phase === 'wrong' && wrong ? wrong.after : pos.fen}
          orientation={me}
          movable={phase === 'solve' ? me : null}
          lastMove={phase === 'wrong' && wrong ? [wrong.from, wrong.to] : pos.last}
          onMove={onMove}
          arrows={arrows}
          marks={marks}
          {...(phase === 'wrong' ? ref.board : null)}
          {...(player.board ? { ...player.board, marks: undefined } : null)}
        />
      }
    >
      {phase === 'solve' && hints > 0 && (
        <CoachNote tone="info" title={hints === 1 ? `Motiv: ${theme?.name ?? 'Taktik'}` : hints === 2 ? 'Tipp' : 'Lösung'}>
          {hints === 1 && <p>{theme?.tip ?? 'Suche Schachs, Schlagzüge und Drohungen.'}</p>}
          {hints === 2 && <p>Mit dieser Figur geht es los.</p>}
          {hints === 3 && <p>Das ist der Zug. Spiele ihn, damit du ihn dir merkst.</p>}
        </CoachNote>
      )}
      {phase === 'wrong' && wrong && (
        <CoachNote tone="bad" title={`Nicht die Lösung: ${moveWords(wrong)}`} line={quick ? null : 'falsch'} seed={puzzle.id + wrong.san}>
          {!quick && ref.state && !ref.state.verdict && <p>Mal sehen, was der Gegner darauf macht …</p>}
          {ref.state?.reply && <p><b>Der Gegner antwortet:</b> {moveWords(ref.state.reply)}</p>}
          {ref.state?.verdict && verdictText(ref.state.verdict).map((t) => <p key={t}>{t}</p>)}
          {fast && !quick && <p>Das ging sehr schnell. Geh vor dem ersten Zug alle Schachs und Schlagzüge durch.</p>}
        </CoachNote>
      )}
      {over && !quick && (
        <CoachNote tone={phase === 'solved' && hints < 3 ? 'good' : 'info'} title={phase === 'solved' ? 'Gelöst' : 'So geht es'} line={phase === 'shown' ? 'gezeigt' : hints > 0 ? 'hilfe' : 'richtig'} seed={puzzle.id}>
          {explainGood(start.current.after, puzzle.moves.slice(1)).map((t) => <p key={t}>{t}</p>)}
          {theme && <p><b>{theme.name}:</b> {theme.what}</p>}
        </CoachNote>
      )}
      {player.panel}
      {!quick && !player.active && (over || (phase === 'wrong' && (ref.state?.verdict?.reply.length ?? 0) > 1)) && (
        <Button
          onClick={() => over
            ? player.start({ title: 'Die Lösung', fen: start.current.after, moves: puzzle.moves.slice(1), max: puzzle.moves.length })
            : player.start({ title: 'So geht es nach deinem Zug weiter', fen: wrong!.after, moves: ref.state!.verdict!.reply })}
        >
          ▶ {over ? 'Lösung Zug für Zug ansehen' : 'Zeigen, wie es weitergeht'}
        </Button>
      )}
      {!quick && (
        <div className="flex flex-wrap gap-2">
          {phase === 'solve' && (
            <>
              <Button disabled={hints >= 3} onClick={hint}>{['Hinweis: Motiv', 'Hinweis: Figur', 'Hinweis: Zug', 'Kein Hinweis mehr'][hints]}</Button>
              <Button variant="ghost" onClick={showSolution}>Lösung zeigen</Button>
            </>
          )}
          {phase === 'wrong' && (
            <>
              <Button variant="primary" className="flex-1" onClick={retry}>Noch einmal versuchen</Button>
              <Button onClick={() => { retry(); showSolution() }}>Lösung zeigen</Button>
            </>
          )}
          {over && <Button variant="primary" className="flex-1" onClick={onNext}>{nextLabel}</Button>}
        </div>
      )}
      {over && !quick && (
        <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted">
          <span>Schwierigkeit {puzzle.rating}</span>
          {delta !== null && <span className="font-bold text-ink">Deine Wertung {delta >= 0 ? '+' : '−'}{Math.abs(delta)}</span>}
          <Link className="inline-flex min-h-11 items-center font-semibold text-accent underline" to={`/analyse?fen=${encodeURIComponent(start.current.after)}&seite=${me}`}>Auf dem Analysebrett ansehen</Link>
        </p>
      )}
    </BoardLayout>
  )
}
