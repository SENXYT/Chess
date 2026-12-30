import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { runQueue } from '../lib/analysis'
import { levelName } from '../lib/bot'
import { saveCurrent, storeComputerGame, type CurrentGame } from '../lib/games-store'
import { coachById } from '../lib/coach'
import { useCoach } from './Coach'
import { PlayGame } from './PlayGame'
import { Button } from './ui'

/** Partie gegen den Computer: jeder Zug wird gespeichert, danach geht es mit einem Tipp zur Analyse. */
export function ComputerGame({ game, onOver, onExit, after }: { game: CurrentGame; onOver?: () => void; onExit: () => void; after: ReactNode }) {
  const nav = useNavigate()
  const coach = useCoach()
  const rival = game.talk ? coach : null
  const [gameId, setGameId] = useState<string | null>(null)
  return (
    <PlayGame
      startFen={game.startFen}
      initialMoves={game.moves}
      myColor={game.myColor}
      level={game.level}
      coach={game.coach}
      rival={rival}
      title={`${rival ? coachById(rival).name : 'Computer'}: ${levelName(game.level)}`}
      onProgress={(moves) => void saveCurrent({ ...game, moves })}
      onOver={(result, moves) => {
        onOver?.()
        if (moves.length < 6) return void saveCurrent(null)
        void storeComputerGame({ ...game, moves, rival: rival ? coachById(rival).name : undefined }, result).then((id) => {
          void saveCurrent(null) // erst, wenn sie sicher gespeichert ist
          setGameId(id)
          void runQueue()
        })
      }}
      onExit={onExit}
      after={
        <>
          {gameId && <p className="text-muted">Schau gleich nach, wo es gut lief und wo nicht. Aus deinen Fehlern werden Übungen.</p>}
          <div className="flex flex-wrap gap-2">
            {gameId && <Button variant="primary" onClick={() => nav(`/partien/${encodeURIComponent(gameId)}`)}>{coach ? `Mit ${coachById(coach).name} auswerten` : 'Partie auswerten'}</Button>}
            {after}
          </div>
        </>
      }
    />
  )
}
