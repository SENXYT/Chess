import { useState } from 'react'
import { START_FEN, tryMove, type Color } from '../lib/chess'
import { moveWords } from '../lib/words'
import { buildSteps, parseMoves } from '../lib/repertoire'
import { Board } from './Board'
import { Button } from './ui'

/** Kleine Zugfolge zum Durchklicken (Fallen, typische Struktur). */
export function LineViewer({ moves, color, autoFrom = 0 }: { moves: string; color: Color; autoFrom?: number }) {
  const [steps] = useState(() => buildSteps(parseMoves(moves), color))
  const [i, setI] = useState(autoFrom)
  const last = i > 0 ? steps[i - 1]! : null
  const next = steps[i]
  return (
    <div className="max-w-sm">
      <Board fen={last ? last.fenAfter : START_FEN} orientation={color} lastMove={last ? [last.uci.slice(0, 2), last.uci.slice(2, 4)] : null} arrows={next ? [{ from: next.uci.slice(0, 2), to: next.uci.slice(2, 4), color: next.mine ? 'green' : 'red' }] : []} />
      <div className="mt-2 flex items-center gap-2">
        <Button aria-label="Zug zurück" disabled={i === 0} onClick={() => setI(i - 1)}>◀</Button>
        <p className="flex-1 text-center font-semibold">{last ? `${last.mine ? 'Du' : 'Gegner'}: ${moveWords(tryMove(last.fenBefore, last.san)!)}` : 'Start'}</p>
        <Button aria-label="Zug vor" disabled={i === steps.length} onClick={() => setI(i + 1)}>▶</Button>
      </div>
    </div>
  )
}
