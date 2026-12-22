import { useState } from 'react'
import { START_FEN, toGerman, type Color } from '../lib/chess'
import { buildSteps, parseMoves } from '../lib/repertoire'
import { Board } from './Board'
import { Button } from './ui'

/** Kleine Zugfolge zum Durchklicken (Fallen, typische Struktur). */
export function LineViewer({ moves, color, autoFrom = 0 }: { moves: string; color: Color; autoFrom?: number }) {
  const [steps] = useState(() => buildSteps(parseMoves(moves), color))
  const [i, setI] = useState(autoFrom)
  const last = i > 0 ? steps[i - 1]! : null
  return (
    <div className="max-w-sm">
      <Board fen={last ? last.fenAfter : START_FEN} orientation={color} lastMove={last ? [last.uci.slice(0, 2), last.uci.slice(2, 4)] : null} />
      <div className="mt-2 flex items-center gap-2">
        <Button aria-label="Zug zurück" disabled={i === 0} onClick={() => setI(i - 1)}>◀</Button>
        <p className="flex-1 text-center font-semibold">{last ? `${last.fenBefore.split(' ')[5]}${last.fenBefore.includes(' w ') ? '.' : '…'} ${toGerman(last.san)}` : 'Start'}</p>
        <Button aria-label="Zug vor" disabled={i === steps.length} onClick={() => setI(i + 1)}>▶</Button>
      </div>
    </div>
  )
}
