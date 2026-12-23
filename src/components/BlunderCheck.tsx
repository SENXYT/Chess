import { useMemo, useState } from 'react'
import { Chess, colorName, PIECE, tryMove, type Move, type Square } from '../lib/chess'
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
import { BoardLayout, Button, Note } from './ui'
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
export function BlunderCheck({ puzzle, top, onResult, onNext }: { puzzle: Puzzle; top: React.ReactNode; onResult: (r: { correct: boolean; ms: number }) => void; onNext: () => void }) {
  const start = useMemo(() => puzzleStart(puzzle), [puzzle])
  const fen = start.after
  const me = start.color === 'w' ? 'b' : 'w'
  const danger = useMemo(() => threats(fen, me), [fen, me])
  const loose = useMemo(() => loosePieces(fen, start.color), [fen, start.color])
  const [step, setStep] = useState(0)
  const [picked, setPicked] = useState<Square[]>([])
  const [checked, setChecked] = useState(false)
  const [final, setFinal] = useState<Move | null>(null)
  const ref = useRefutation(me)
  const player = useLinePlayer(me, step)
  const [t0] = useState(() => performance.now())

  const solution = step === 0 ? danger.map((d) => d.square) : loose.filter((x) => x.reach !== 'eingebaut').map((x) => x.square)
  /** Stimmt, wird aber nicht verlangt */
  const extra = step === 1 ? loose.filter((x) => x.reach === 'eingebaut').map((x) => x.square) : []
  const wrongPicks = picked.filter((s) => !solution.includes(s) && !extra.includes(s))
  const missed = solution.filter((s) => !picked.includes(s))
  const right = !wrongPicks.length && !missed.length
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
      setFinal(m)
      const ok = isSolution(puzzle, 1, m)
      play(ok ? 'good' : 'bad')
      onResult({ correct: ok, ms: performance.now() - t0 })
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
    { q: '1. Was droht der Gegner?', t: 'Tippe alle deine Figuren und Bauern an, die der Gegner jetzt mit Gewinn schlagen könnte.' },
    { q: '2. Was ist beim Gegner ungedeckt?', t: 'Tippe alle gegnerischen Figuren und Bauern an, die niemand deckt. Was hinter anderen Figuren eingebaut ist, darfst du weglassen.' },
    { q: '3. Was ist dein bester Zug?', t: 'Sieh dir zuerst an, ob du Schach geben oder etwas schlagen kannst. Spiele dann deinen besten Zug. Jeder erlaubte Zug geht.' },
  ][step]

  const names = (l: Square[]) => l.map((x) => `${PIECE[new Chess(fen).get(x)!.type].name} auf ${x}`).join(', ')
  const reach = (r: string) => loose.filter((x) => x.reach === r).map((x) => x.square)
  return (
    <BoardLayout
      top={top}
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
                  if (checked || !new Chess(fen).get(sq)) return
                  setPicked((p) => (p.includes(sq) ? p.filter((x) => x !== sq) : [...p, sq]))
                }
              : undefined
          }
          {...(step === 3 ? ref.board : null)}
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
        <CoachNote line={right ? 'richtig' : 'falsch'} seed={fen + step} tone={right ? 'good' : 'bad'} title={right ? 'Genau' : missed.length ? `${missed.length} übersehen` : 'Nicht ganz'}>
          {step === 0 && (danger.length ? danger.map((d) => <p key={d.square}>{d.text}</p>) : <p>Es droht kein direkter Verlust.</p>)}
          {step === 0 && wrongPicks.map((x) => <p key={x}>{whySafe(fen, x)}</p>)}
          {step === 1 && (
            <>
              {reach('schlagen').length > 0 && <p><b>Kannst du sofort schlagen:</b> {names(reach('schlagen'))}</p>}
              {reach('angreifen').length > 0 && <p><b>Kannst du mit dem nächsten Zug angreifen:</b> {names(reach('angreifen'))}</p>}
              {solution.length === 0 && <p>Es ist nichts ungedeckt, was du erreichen kannst.</p>}
              {extra.length > 0 && <p><b>Auch ungedeckt, aber gerade nicht erreichbar</b> (musstest du nicht nennen): {names(extra)}</p>}
              {wrongPicks.map((x) => <p key={x}>{names([x])}: {new Chess(fen).get(x)!.color === me ? 'gehört dir.' : new Chess(fen).get(x)!.type === 'k' ? 'Der König zählt nicht.' : `wird gedeckt (${names(new Chess(fen).attackers(x, start.color))}).`}</p>)}
            </>
          )}
        </CoachNote>
      )}
      {step < 2 && (checked ? <Button variant="primary" onClick={advance}>Nächste Frage</Button> : <Button variant="primary" onClick={check}>{picked.length ? `Prüfen (${picked.length} markiert)` : step === 0 ? 'Es droht nichts' : 'Alles ist gedeckt'}</Button>)}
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
