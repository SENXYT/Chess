import { useEffect, useMemo, useRef, useState } from 'react'
import { START_FEN, tryMove, type Move } from '../lib/chess'
import { logTime } from '../lib/days'
import { finishLine, markLineKnown } from '../lib/openings-store'
import { cardId, type Line } from '../lib/repertoire'
import { refreshOpeningBlock } from '../lib/session'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import { Board } from './Board'
import { CoachNote } from './Coach'
import { useLinePlayer } from './LinePlayer'
import { OtherMoves } from './OtherMoves'
import { moveSide, Task } from './Task'
import { Actions, Bar, BoardLayout, Button, CloseButton, Note } from './ui'
import { useKeys } from './useKeys'

/** Runde 1: Züge mit Pfeil und Erklärung nachspielen. Runde 2: dieselbe Variante aus dem Kopf. */
interface Props {
  line: Line
  /** Beim Ansehen erst hier anfangen, davor ist alles bekannt */
  from?: number
  /** Statt „Variante gelernt“ zu merken. Ergebnis: Wird der Zug später wieder abgefragt? */
  save?: (missed: Set<string>) => Promise<boolean>
  onDone: () => void
  onExit: () => void
}
export function LearnLine({ line, from = 0, save, onDone, onExit }: Props) {
  const [round, setRound] = useState<1 | 2 | 3>(1)
  const [i, setI] = useState(from)
  const [again, setAgain] = useState(false)
  const [wrong, setWrong] = useState<string | null>(null)
  const missed = useRef(new Set<string>())
  const t0 = useRef(performance.now())
  /** Vorführung: Was, wenn der Gegner anders spielt? */
  const player = useLinePlayer(line.color, `${round}:${i}`)
  const steps = line.steps
  const step = steps[i]
  const fen = step ? step.fenBefore : steps.length ? steps[steps.length - 1]!.fenAfter : START_FEN
  const last = i > 0 ? steps[i - 1]! : null
  const words = step ? moveWords(tryMove(step.fenBefore, step.san)!) : ''
  const lastMine = useMemo(() => [...steps.slice(0, i)].reverse().find((s) => s.mine), [i, steps])

  useEffect(() => {
    if (!step || step.mine || round === 3) return
    const t = setTimeout(() => {
      play('move')
      setI(i + 1)
    }, round === 1 ? 1300 : 600)
    return () => clearTimeout(t)
  }, [i, round, step])

  useEffect(() => {
    if (step || round === 3) return
    if (round === 2) {
      // Erst speichern, dann „gelernt“ melden
      void (save ? save(missed.current).then(setAgain) : finishLine(line, missed.current)).then(() => {
        void logTime(performance.now() - t0.current)
        play('good')
        setRound(3)
      })
    }
  }, [step, round])

  const onMove = (m: Move) => {
    if (!step) return
    if (m.san === step.san) {
      setWrong(null)
      setI(i + 1)
    } else {
      play('bad')
      setWrong(moveWords(m))
      if (round === 2) missed.current.add(cardId(line.color, step.key, step.san))
    }
  }
  const startRecall = () => {
    setRound(2)
    setI(0)
    setWrong(null)
  }
  useKeys({ Enter: !step ? (round === 1 ? startRecall : onDone) : undefined })
  // Mein Zug grün, der Zug des Gegners rot
  const showArrow = step && (step.mine ? round === 1 || wrong !== null : true)

  return (
    <BoardLayout
      top={
        <>
          <CloseButton onClick={onExit} />
          <div className="flex-1">
            <p className="mb-1.5 text-sm font-semibold">{line.name}<span className="float-right font-normal text-muted">{round === 1 ? 'Ansehen' : 'Aus dem Kopf'}</span></p>
            <Bar label="Fortschritt" value={(i + (round > 1 ? steps.length : 0) - from) / (steps.length * 2 - from)} />
          </div>
        </>
      }
      task={step && !player.active && (
        <Task
          steady
          title={!step.mine ? `Gegner: ${words}` : round === 1 ? `Spiele: ${words}` : 'Welcher Zug kommt jetzt?'}
          side={step.mine ? moveSide(line.color) : { color: line.color === 'w' ? 'b' : 'w', mine: false, text: 'Der Gegner zieht' }}
        />
      )}
      board={
        <Board
          fen={fen}
          orientation={line.color}
          movable={step?.mine && !player.active ? line.color : null}
          lastMove={last ? [last.uci.slice(0, 2), last.uci.slice(2, 4)] : null}
          onMove={onMove}
          arrows={showArrow && step ? [{ from: step.uci.slice(0, 2), to: step.uci.slice(2, 4), color: step.mine ? 'green' : 'red' }] : []}
          {...player.board}
        />
      }
    >
      {round === 1 && i === 0 && line.when && <p className="text-muted">Darum geht es gleich: {line.when}</p>}
      {step?.mine && round === 1 && !player.active && <p className="text-lg">{step.why}</p>}
      {step?.mine && round === 1 && last && !last.mine && <OtherMoves key={i} line={line} step={last} me={line.color} player={player} />}
      {player.panel}
      {step && !step.mine && (step.why ? <p>{step.why}</p> : lastMine && round === 1 && <p className="text-muted">{lastMine.why}</p>)}
      {round === 1 && i <= 2 && !save && <Button className="self-start" onClick={() => void markLineKnown(line.id, true).then(() => refreshOpeningBlock()).then(onDone)}>Diese Variante kann ich schon</Button>}
      {wrong && step && (
        <CoachNote tone="bad" title={`Nicht ${wrong}`} line="falsch" seed={wrong}>
          <p>Hier kommt: {words}. {step.why}</p>
        </CoachNote>
      )}
      {!step && round === 1 && (
        <>
          <Note tone="info" title="Das war die ganze Variante">Jetzt spielst du sie noch einmal, ohne Pfeile.</Note>
          <Actions><Button variant="primary" onClick={startRecall}>Aus dem Kopf spielen</Button></Actions>
        </>
      )}
      {round === 3 && (
        <>
          {save ? (
            <CoachNote tone="good" title="Theorie geübt" line="richtig" seed={missed.current.size}>
              <p>{missed.current.size === 0 ? 'Alles richtig.' : 'Schau sie dir bei Gelegenheit noch einmal an.'}{again && ' Die App fragt dich später noch einmal danach.'}</p>
            </CoachNote>
          ) : <CoachNote tone="good" title="Variante gelernt" line="richtig" seed={missed.current.size}>
            <p>{missed.current.size === 0 ? 'Alles richtig.' : `${missed.current.size} ${missed.current.size === 1 ? 'Stellung war' : 'Stellungen waren'} noch unsicher und ${missed.current.size === 1 ? 'kommt' : 'kommen'} morgen wieder.`} Die übrigen Stellungen fragt dich die App in den nächsten Tagen ab.</p>
          </CoachNote>}
          <Actions><Button variant="primary" onClick={onDone}>Weiter</Button></Actions>
        </>
      )}
    </BoardLayout>
  )
}
