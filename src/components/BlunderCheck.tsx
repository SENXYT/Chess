import { useMemo, useRef, useState } from 'react'
import { Chess, PIECE, tryMove, type Move, type Square } from '../lib/chess'
import { explainGood } from '../lib/explain'
import { loosePieces } from '../lib/facts'
import { verdictText } from '../lib/judge'
import { moveWords } from '../lib/words'
import type { Puzzle } from '../lib/db'
import { isSolution, puzzleStart } from '../lib/puzzles'
import { play } from '../lib/sound'
import { Board } from './Board'
import { threats, whySafe } from './HangingDrill'
import { CoachNote } from './Coach'
import { moveSide, pickSide, Task, wrongSide } from './Task'
import { Actions, BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'
import { useLinePlayer } from './LinePlayer'
import { useRefutation } from './useRefutation'

/** Passt die Stellung zu den drei Fragen? Ohne Schach (sonst ist Frage 1 sinnlos), mit etwas zu finden, aber nicht zu viel. */
export function suitsCheck(p: Puzzle): boolean {
  const s = puzzleStart(p)
  if (new Chess(s.after).isCheck()) return false
  const danger = threats(s.after, s.color === 'w' ? 'b' : 'w').length
  const loose = loosePieces(s.after, s.color).filter((x) => x.reach !== 'eingebaut').length
  return danger + loose > 0 && danger <= 3 && loose <= 4
}

/** Die drei Fragen vor jedem Zug – jede Antwort wird auf dem Brett gegeben und nachgerechnet. */
export function BlunderCheck({ puzzle, top, onResult, onNext }: { puzzle: Puzzle; top: React.ReactNode; onResult: (r: { correct: boolean; ms: number }, /** richtig beantwortete Fragen vor dem Zug */ asked: number) => void; onNext: () => void }) {
  const start = useMemo(() => puzzleStart(puzzle), [puzzle])
  const fen = start.after
  const me = start.color === 'w' ? 'b' : 'w'
  const danger = useMemo(() => threats(fen, me), [fen, me])
  const loose = useMemo(() => loosePieces(fen, start.color), [fen, start.color])
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState<Square[]>([])
  const [checked, setChecked] = useState(false)
  const [other, setOther] = useState(false)
  const [final, setFinal] = useState<Move | null>(null)
  const ref = useRefutation(me)
  const player = useLinePlayer(me, step)
  const asks = useRef(0)
  const [t0] = useState(() => performance.now())

  const solution = step === 0 ? danger.map((d) => d.square) : loose.filter((x) => x.reach !== 'eingebaut').map((x) => x.square)
  /** Stimmt, wird aber nicht verlangt */
  const extra = step === 1 ? loose.filter((x) => x.reach === 'eingebaut').map((x) => x.square) : []
  const wrongPicks = picked.filter((s) => !solution.includes(s) && !extra.includes(s))
  const missed = solution.filter((s) => !picked.includes(s))
  const right = !wrongPicks.length && !missed.length
  const advance = () => {
    window.scrollTo(0, 0)
    setStep(step + 1)
    setPicked([])
    setOther(false)
    setChecked(false)
  }
  const check = () => {
    setChecked(true)
    if (right) asks.current++
    play(right ? 'good' : 'bad')
  }
  const onMove = (m: Move) => {
    if (step === 2) {
      setFinal(m)
      const ok = isSolution(puzzle, 1, m)
      play(ok ? 'good' : 'bad')
      onResult({ correct: ok, ms: performance.now() - t0 }, asks.current)
      setStep(3)
      if (!ok) void ref.show(fen, m)
    }
  }
  useKeys({ Enter: step === 3 ? onNext : step < 2 ? (checked ? advance : check) : undefined })

  const marks: Record<string, 'good' | 'bad' | 'hint'> = {}
  if (step < 2) {
    for (const s of picked) marks[s] = checked ? (wrongPicks.includes(s) ? 'bad' : 'good') : 'hint'
    if (checked) for (const s of solution) marks[s] ??= 'hint'
  }
  const ok = final && isSolution(puzzle, 1, final)
  const sol = tryMove(fen, puzzle.moves[1]!)!
  const Q = [
    { q: '1. Welche deiner Figuren kann der Gegner schlagen?', t: 'Bauern zählen mit. Es zählt nur, was er mit Gewinn schlagen könnte. Vielleicht ist es auch nichts.' },
    { q: '2. Welche gegnerischen Figuren sind ungedeckt?', t: 'Ungedeckt heißt: Niemand passt auf sie auf. Bauern zählen mit. Was hinter anderen Figuren eingebaut ist, darfst du weglassen.' },
    { q: '3. Was ist dein bester Zug?', t: 'Sieh dir zuerst an, ob du Schach geben oder etwas schlagen kannst. Spiele dann deinen Zug.' },
  ][Math.min(step, 2)]!
  const asked = step === 0 ? pickSide(me, true) : step === 1 ? pickSide(start.color, false) : moveSide(me)

  const names = (l: Square[]) => l.map((x) => `${PIECE[new Chess(fen).get(x)!.type].name} auf ${x}`).join(', ')
  const reach = (r: string) => loose.filter((x) => x.reach === r).map((x) => x.square)
  return (
    <BoardLayout
      top={top}
      task={!(step < 2 && checked) && step < 3 && (
        <Task title={Q.q} say={Q.q.slice(3)} side={asked} flash={other && !checked ? { tone: 'warn', text: wrongSide(asked) } : undefined}><p>{Q.t}</p></Task>
      )}
      board={
        <Board
          fen={final ? final.after : fen}
          orientation={me}
          lastMove={final ? [final.from, final.to] : [start.from, start.to]}
          marks={marks}
          movable={step === 2 ? me : null}
          onMove={onMove}
          onSquare={
            step < 2
              ? (sq) => {
                  const p = new Chess(fen).get(sq)
                  if (checked || !p) return
                  setOther(p.color !== asked.color)
                  if (p.color !== asked.color) return
                  setPicked((p) => (p.includes(sq) ? p.filter((x) => x !== sq) : [...p, sq]))
                }
              : undefined
          }
          {...(step === 3 ? ref.board : null)}
          {...player.board}
        />
      }
    >
      {step < 2 && checked && <p className="-mb-1 text-muted">{Q.q.slice(3)}</p>}
      {step < 2 && checked && (
        <CoachNote line={right ? 'richtig' : 'falsch'} seed={fen + step} tone={right ? 'good' : 'bad'} title={right ? 'Genau' : missed.length ? `${missed.length} übersehen` : 'Nicht ganz'}>
          {step === 0 && (danger.length ? danger.map((d) => <p key={d.square}>{d.text}</p>) : <p>Es droht kein direkter Verlust.</p>)}
          {step === 0 && wrongPicks.map((x) => <p key={x}>{whySafe(fen, x, me)}</p>)}
          {step === 1 && (
            <>
              {reach('schlagen').length > 0 && <p><b>Kannst du sofort schlagen:</b> {names(reach('schlagen'))}</p>}
              {reach('angreifen').length > 0 && <p><b>Kannst du mit dem nächsten Zug angreifen:</b> {names(reach('angreifen'))}</p>}
              {solution.length === 0 && <p>Es ist nichts ungedeckt, was du erreichen kannst.</p>}
              {extra.length > 0 && <p><b>Auch ungedeckt, aber gerade nicht erreichbar</b> (musstest du nicht nennen): {names(extra)}</p>}
              {wrongPicks.map((x) => <p key={x}>{names([x])}: {new Chess(fen).get(x)!.type === 'k' ? 'Der König zählt nicht.' : `wird gedeckt (${names(new Chess(fen).attackers(x, start.color))}).`}</p>)}
            </>
          )}
        </CoachNote>
      )}
      {step < 2 && <Actions>{checked ? <Button variant="primary" onClick={advance}>Nächste Frage</Button> : <Button variant="primary" onClick={check}>{picked.length ? `Prüfen (${picked.length} markiert)` : step === 0 ? 'Keine davon' : 'Alles ist gedeckt'}</Button>}</Actions>}
      {step === 3 && (
        <>
          <CoachNote tone={ok ? 'good' : 'bad'} title={ok ? 'Bester Zug gefunden' : `Nicht der beste Zug: ${moveWords(final!)}`} line={ok ? 'richtig' : 'falsch'} seed={puzzle.id}>
            {ok && explainGood(fen, puzzle.moves.slice(1)).map((t) => <p key={t}>{t}</p>)}
            {ref.state?.reply && <p><b>Der Gegner antwortet:</b> {moveWords(ref.state.reply)}</p>}
            {ref.state?.verdict && verdictText(ref.state.verdict).map((t) => <p key={t}>{t}</p>)}
          </CoachNote>
          {!ok && (
            <Note tone="good" title={`Besser: ${moveWords(sol)}`}>
              {explainGood(fen, puzzle.moves.slice(1)).map((t) => <p key={t}>{t}</p>)}
              <p>Die Aufgabe kommt in ein paar Tagen noch einmal.</p>
            </Note>
          )}
          {player.panel}
          {!player.active && <Button onClick={() => player.start({ title: 'Die Lösung', fen, moves: puzzle.moves.slice(1), max: puzzle.moves.length })}>▶ Lösung Zug für Zug ansehen</Button>}
          <Actions><Button variant="primary" onClick={onNext}>Weiter</Button></Actions>
        </>
      )}
    </BoardLayout>
  )
}
