import { useMemo, useState } from 'react'
import { Chess, colorName, PIECE, tryMove, uciOf, type Move, type Square } from '../lib/chess'
import { explainGood } from '../lib/explain'
import { forcingMoves, undefended } from '../lib/facts'
import { verdictText } from '../lib/judge'
import { moveWords } from '../lib/words'
import type { Puzzle } from '../lib/db'
import { isSolution, puzzleStart } from '../lib/puzzles'
import { play } from '../lib/sound'
import { Board } from './Board'
import { threats } from './HangingDrill'
import { BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'
import { useLinePlayer } from './LinePlayer'
import { MoveIcon } from './Moves'
import { useRefutation } from './useRefutation'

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
  const ref = useRefutation(me)
  const player = useLinePlayer(me, step)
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
      if (!ok) void ref.show(fen, m)
    }
  }
  useKeys({ Enter: step === 4 ? onNext : step < 2 ? (checked ? advance : check) : step === 2 ? () => setStep(3) : undefined })

  const marks: Record<string, 'good' | 'bad' | 'hint'> = {}
  if (step < 2) {
    for (const s of picked) marks[s] = checked ? (solution.includes(s) ? 'good' : 'bad') : 'hint'
    if (checked) for (const s of solution) marks[s] ??= 'hint'
  }
  const ok = final && isSolution(puzzle, 1, final)
  const sol = tryMove(fen, puzzle.moves[1]!)!
  const missedForcing = forcing.filter((m) => !found.some((x) => uciOf(x) === uciOf(m)))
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
          arrows={step === 2 ? found.map((m) => ({ from: m.from, to: m.to })) : step === 3 ? missedForcing.map((m) => ({ from: m.from, to: m.to, color: 'yellow' as const })) : []}
          {...(step === 4 ? ref.board : null)}
          {...player.board}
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
          <p className="font-semibold">{found.length} von {forcing.length} gefunden</p>
          {found.length > 0 && <p className="flex flex-wrap gap-x-3">{found.map((m) => <MoveIcon key={uciOf(m)} m={m} />)}</p>}
          <Button variant="primary" onClick={() => setStep(3)}>{found.length === forcing.length ? 'Weiter' : 'Mehr sehe ich nicht'}</Button>
        </>
      )}
      {step === 3 && missedForcing.length > 0 && (
        <Note tone="warn" title="Das gab es auch noch">
<p>Die gelben Pfeile zeigen die Schachs und Schlagzüge, die du nicht genannt hast.</p>
        </Note>
      )}
      {step === 4 && (
        <>
          <Note tone={ok ? 'good' : 'bad'} title={ok ? 'Bester Zug gefunden' : `Nicht der beste Zug: ${moveWords(final!)}`}>
            {ok && explainGood(fen, puzzle.moves.slice(1)).map((t) => <p key={t}>{t}</p>)}
            {ref.state?.reply && <p><b>Der Gegner antwortet:</b> {moveWords(ref.state.reply)}</p>}
            {ref.state?.verdict && verdictText(ref.state.verdict).map((t) => <p key={t}>{t}</p>)}
          </Note>
          {!ok && (
            <Note tone="good" title={`Besser: ${moveWords(sol)}`}>
              {explainGood(fen, puzzle.moves.slice(1)).map((t) => <p key={t}>{t}</p>)}
              <p>Die Aufgabe kommt morgen wieder.</p>
            </Note>
          )}
          {player.panel}
          {!player.active && <Button onClick={() => player.start({ title: 'Die Lösung', fen, moves: puzzle.moves.slice(1), max: puzzle.moves.length })}>▶ Lösung Zug für Zug ansehen</Button>}
          <Button variant="primary" onClick={onNext}>Weiter</Button>
        </>
      )}
    </BoardLayout>
  )
}
