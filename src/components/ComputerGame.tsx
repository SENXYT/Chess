import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { runQueue } from '../lib/analysis'
import { levelName } from '../lib/bot'
import { saveCurrent, storeComputerGame, type CurrentGame } from '../lib/games-store'
import { PlayGame } from './PlayGame'
import { Button } from './ui'

/** Partie gegen den Computer: jeder Zug wird gespeichert, danach geht es mit einem Tipp zur Analyse. */
export function ComputerGame({ game, onExit, after }: { game: CurrentGame; onExit: () => void; after: ReactNode }) {
  const nav = useNavigate()
  const [gameId, setGameId] = useState<string | null>(null)
  return (
    <PlayGame
      startFen={game.startFen}
      initialMoves={game.moves}
      myColor={game.myColor}
      level={game.level}
      coach={game.coach}
      title={`Computer: ${levelName(game.level)}`}
      onProgress={(moves) => void saveCurrent({ ...game, moves })}
      onOver={(result, moves) => {
        void saveCurrent(null)
        if (moves.length < 6) return
        void storeComputerGame({ ...game, moves }, result).then((id) => {
          setGameId(id)
          void runQueue()
        })
      }}
      onExit={onExit}
      after={
        <>
          {gameId && <p className="text-muted">Sieh dir gleich an, wo die Partie gekippt ist. Aus deinen Fehlern werden Übungen.</p>}
          <div className="flex flex-wrap gap-2">
            {gameId && <Button variant="primary" onClick={() => nav(`/partien/${encodeURIComponent(gameId)}`)}>Partie ansehen und lernen</Button>}
            {after}
          </div>
        </>
      }
    />
  )
}
