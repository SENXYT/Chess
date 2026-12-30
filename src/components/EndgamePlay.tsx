import { useRef, useState } from 'react'
import { endgameById } from '../data/endgames'
import { recordEndgame } from '../lib/endgames-store'
import { pawnRace, raceText } from '../lib/quadrat'
import { PlayGame } from './PlayGame'
import { Button, Note } from './ui'

const square = (fen: string) => pawnRace(fen)?.squares ?? []

/** `id` = Endspiel:Nummer. Erst kurze Erklärung, dann gegen Stockfish ausspielen. */
export function EndgamePlay({ id, onSolved, onDone, onExit }: { id: string; onSolved?: () => void; onDone: (ok: boolean) => void; onExit: () => void }) {
  const [eid, n] = id.split(':')
  const def = endgameById(eid!)!
  const pos = def.positions[Number(n)]!
  const [round, setRound] = useState(0)
  const [ok, setOk] = useState<boolean | null>(null)
  /** Mit Tipp oder „Rückgängig“ geschafft zählt noch nicht als gekonnt */
  const helped = useRef(false)
  const rule = def.id === 'quadratregel'
  const steps = <ol className="list-decimal space-y-1 pl-5">{def.explain.map((t) => <li key={t}>{t}</li>)}</ol>
  return (
    <PlayGame
      key={round}
      startFen={pos.fen}
      myColor={pos.me}
      level={3200}
      coach={false}
      zone={rule ? square : undefined}
      onHelp={() => { helped.current = true }}
      title={def.name}
      drawAfter={pos.goal === 'draw' ? 15 : undefined}
      hint={(fen, myTurn) => {
        const race = rule && myTurn ? pawnRace(fen) : null
        return <div className="space-y-2">
          <Note tone="info" title={pos.goal === 'win' ? 'Ziel: Gewinnen' : 'Ziel: Unentschieden halten'}><p>{pos.task}</p>{rule && <p className="mt-1 min-h-12">{race && raceText(race, pos.me)}</p>}</Note>
          <details open>
            <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">So geht es</summary>
            {steps}
          </details>
        </div>
      }}
      onOver={(result) => {
        const won = result === (pos.me === 'w' ? '1-0' : '0-1')
        const good = pos.goal === 'win' ? won : won || result === '1/2-1/2'
        setOk(good)
        if (good) onSolved?.()
        void recordEndgame(id, good && !helped.current)
      }}
      onExit={onExit}
      after={
        <>
          {ok !== null && (
            <Note tone={ok ? 'good' : 'warn'} title={!ok ? 'Noch nicht geschafft. So geht es:' : helped.current ? 'Mit Hilfe geschafft' : 'Ziel erreicht'}>
              {!ok ? <>{steps}<p className="mt-2">Spiel es noch einmal. „Tipp“ zeigt dir einen guten Zug.</p></> : <p>{helped.current ? 'Morgen kommt es wieder. Dann versuchst du es allein.' : 'Das Endspiel kommt zur Wiederholung zurück, damit es sitzt.'}</p>}
            </Note>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant={ok ? 'primary' : 'secondary'} onClick={() => onDone(!!ok)}>Weiter</Button>
            <Button variant={ok ? 'secondary' : 'primary'} onClick={() => { helped.current = false; setOk(null); setRound(round + 1) }}>Noch einmal</Button>
          </div>
        </>
      }
    />
  )
}
