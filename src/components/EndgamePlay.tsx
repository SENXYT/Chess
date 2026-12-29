import { useState } from 'react'
import { endgameById } from '../data/endgames'
import { recordEndgame } from '../lib/endgames-store'
import { PlayGame } from './PlayGame'
import { CoachNote } from './Coach'
import { Button, Note } from './ui'

/** `id` = Endspiel:Nummer. Erst kurze Erklärung, dann gegen Stockfish ausspielen. */
export function EndgamePlay({ id, onSolved, onDone, onExit }: { id: string; onSolved?: () => void; onDone: (ok: boolean) => void; onExit: () => void }) {
  const [eid, n] = id.split(':')
  const def = endgameById(eid!)!
  const pos = def.positions[Number(n)]!
  const [round, setRound] = useState(0)
  const [ok, setOk] = useState<boolean | null>(null)
  return (
    <PlayGame
      key={round}
      startFen={pos.fen}
      myColor={pos.me}
      level={3200}
      coach={false}
      canUndo={false}
      title={def.name}
      drawAfter={pos.goal === 'draw' ? 15 : undefined}
      hint={
        <div className="space-y-2">
          <Note tone="info" title={pos.goal === 'win' ? 'Ziel: Gewinnen' : 'Ziel: Unentschieden halten'}><p>{pos.task}</p></Note>
          <details open={round === 0}>
            <summary className="cursor-pointer py-1 font-semibold">So geht es</summary>
            <ol className="list-decimal space-y-1 pl-5">{def.explain.map((t) => <li key={t}>{t}</li>)}</ol>
          </details>
        </div>
      }
      onOver={(result) => {
        const won = result === (pos.me === 'w' ? '1-0' : '0-1')
        const good = pos.goal === 'win' ? won : won || result === '1/2-1/2'
        setOk(good)
        if (good) onSolved?.()
        void recordEndgame(id, good)
      }}
      onExit={onExit}
      after={
        <>
          {ok !== null && <CoachNote line={ok ? 'richtig' : 'falsch'} seed={id + round} tone={ok ? 'good' : 'bad'} title={ok ? 'Ziel erreicht' : 'Ziel verfehlt'}><p>{ok ? 'Das Endspiel kommt zur Wiederholung zurück, damit es sitzt.' : 'Morgen kommt es wieder. Lies die Schritte noch einmal und versuche es gleich erneut.'}</p></CoachNote>}
          <div className="flex flex-wrap gap-2">
            <Button variant={ok ? 'primary' : 'secondary'} onClick={() => onDone(!!ok)}>Weiter</Button>
            <Button variant={ok ? 'secondary' : 'primary'} onClick={() => { setOk(null); setRound(round + 1) }}>Noch einmal</Button>
          </div>
        </>
      }
    />
  )
}
