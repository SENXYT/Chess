import { useMemo, useState } from 'react'
import { Chess, colorName, PIECE, toGerman, uciOf, type Move, type Square } from '../lib/chess'
import { forcingMoves, isCheckMove, undefended } from '../lib/facts'
import type { Puzzle } from '../lib/db'
import { isSolution, puzzleStart } from '../lib/puzzles'
import { play } from '../lib/sound'
import { Board } from './Board'
import { threats } from './HangingDrill'
import { BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'

/** Die drei Fragen vor jedem Zug – jede Antwort wird auf dem Brett gegeben und nachgerechnet. */
export function BlunderCheck({ puzzle, top, onResult, onNext }: { puzzle: Puzzle; top: React.ReactNode; onResult: (r: { correct: boolean; ms: number }) => void; onNext: () => void }) {
  const start = useMemo(() => puzzleStart(puzzle), [puzzle])
  const fen = start.after
  const me = start.color === 'w' ? 'b' : 'w'
  const inCheck = useMemo(() => new Chess(fen).isCheck(), [fen])
  const danger = useMemo(() => threats(fen, me), [fen, me])
  const loose = useMemo(() => undefended(fen, start.color), [fen, start.color])
  const forcing = useMemo(() => forcingMoves(fen), [fen])
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState<Square[]>([])
  const [checked, setChecked] = useState(false)
  const [found, setFound] = useState<Move[]>([])
  const [final, setFinal] = useState<Move | null>(null)
  const [t0] = useState(() => performance.now())

  const solution = step === 0 ? danger.map((d) => d.square) : loose
  const right = solution.length === picked.length && solution.every((s) => picked.includes(s))
  const advance = () => {
    setStep(step + 1)
    setPicked([])
    setChecked(false)
  }
  const check = () => {
    setChecked(true)
    play(right ? 'good' : 'bad')
  }
  const onMove = (m: Move) => {
    if (step === 2) {
      if (forcing.some((x) => uciOf(x) === uciOf(m)) && !found.some((x) => uciOf(x) === uciOf(m))) {
        setFound([...found, m])
        play('good')
      }
      return
    }
    if (step === 3) {
      setFinal(m)
      const ok = isSolution(puzzle, 1, m)
      play(ok ? 'good' : 'bad')
      onResult({ correct: ok, ms: performance.now() - t0 })
      setStep(4)
    }
  }
  useKeys({ Enter: step === 4 ? onNext : step < 2 ? (checked ? advance : check) : step === 2 ? () => setStep(3) : undefined })

  const marks: Record<string, 'good' | 'bad' | 'hint'> = {}
  if (step < 2) {
    for (const s of picked) marks[s] = checked ? (solution.includes(s) ? 'good' : 'bad') : 'hint'
    if (checked) for (const s of solution) marks[s] ??= 'hint'
  }
  const ok = final && isSolution(puzzle, 1, final)
  const sol = puzzle.moves[1]!
  const Q = [
    { q: '1. Was droht der Gegner?', t: inCheck ? 'Du stehst im Schach. Tippe trotzdem alles an, was der Gegner sonst noch mit Gewinn schlagen könnte.' : 'Tippe alle deine Figuren und Bauern an, die der Gegner jetzt mit Gewinn schlagen könnte.' },
    { q: '2. Welche Figur ist ungedeckt?', t: 'Tippe alle gegnerischen Figuren an, die niemand deckt. Bauern und König zählen nicht. Solche Figuren sind die besten Ziele.' },
    { q: '3. Schachs, Schlagzüge, Drohungen?', t: 'Spiele auf dem Brett jedes Schach und jeden Schlagzug an, den du siehst. Drohungen merkst du dir.' },
    { q: 'Jetzt dein Zug', t: 'Du kennst die Stellung. Spiele den besten Zug.' },
  ][step]

  return (
    <BoardLayout
      top={top}
      board={
        <Board
          fen={final ? final.after : fen}
          orientation={me}
          lastMove={final ? [final.from, final.to] : [start.from, start.to]}
          marks={marks}
          movable={step === 2 || step === 3 ? me : null}
          onMove={onMove}
          onSquare={
            step < 2
              ? (sq) => {
                  if (checked || !new Chess(fen).get(sq)) return
                  setPicked((p) => (p.includes(sq) ? p.filter((x) => x !== sq) : [...p, sq]))
                }
              : undefined
          }
          arrows={step === 2 ? found.map((m) => ({ from: m.from, to: m.to })) : []}
        />
      }
    >
      {Q && (
        <div>
          <p className="text-lg font-bold">{Q.q}</p>
          <p className="text-muted">{step === 0 ? `Du spielst ${colorName(me)}. ` : ''}{Q.t}</p>
        </div>
      )}
      {step < 2 && checked && (
        <Note tone={right ? 'good' : 'bad'} title={right ? 'Genau' : 'Nicht ganz'}>
          {step === 0 && (danger.length ? danger.map((d) => <p key={d.square}>{d.text}</p>) : <p>{inCheck ? 'Außer dem Schach droht kein Materialverlust.' : 'Es droht kein direkter Materialverlust.'}</p>)}
          {step === 1 && (loose.length ? <p>Ungedeckt: {loose.map((s) => `${PIECE[new Chess(fen).get(s)!.type].name} ${s}`).join(', ')}</p> : <p>Alle Figuren des Gegners sind gedeckt.</p>)}
        </Note>
      )}
      {step < 2 && (checked ? <Button variant="primary" onClick={advance}>Nächste Frage</Button> : <Button variant="primary" onClick={check}>{picked.length ? `Prüfen (${picked.length} markiert)` : 'Keine'}</Button>)}
      {step === 2 && (
        <>
          <p className="font-semibold">{found.length} von {forcing.length} gefunden{found.length > 0 && `: ${found.map((m) => toGerman(m.san)).join(', ')}`}</p>
          <Button variant="primary" onClick={() => setStep(3)}>{found.length === forcing.length ? 'Weiter' : 'Mehr sehe ich nicht'}</Button>
        </>
      )}
      {step === 3 && forcing.length > found.length && (
        <Note tone="warn" title="Das gab es auch noch">
          <p>{forcing.filter((m) => !found.some((x) => uciOf(x) === uciOf(m))).map((m) => `${toGerman(m.san)} (${isCheckMove(m) ? 'Schach' : 'Schlagzug'})`).join(', ')}</p>
        </Note>
      )}
      {step === 4 && (
        <>
          <Note tone={ok ? 'good' : 'bad'} title={ok ? 'Bester Zug gefunden' : `${toGerman(final!.san)} ist nicht der beste Zug`}>
            {!ok && <p>Besser: {toGerman(new Chess(fen).move({ from: sol.slice(0, 2), to: sol.slice(2, 4), promotion: sol[4] }).san)}. Die Aufgabe kommt morgen wieder.</p>}
          </Note>
          <Button variant="primary" onClick={onNext}>Weiter</Button>
        </>
      )}
    </BoardLayout>
  )
}
