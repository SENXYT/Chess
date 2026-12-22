import { useMemo, useState } from 'react'
import { Chess, colorName, PIECE, type Square } from '../lib/chess'
import { captureGain, hangingSquares, withTurn } from '../lib/facts'
import type { Puzzle } from '../lib/db'
import { puzzleStart } from '../lib/puzzles'
import { play } from '../lib/sound'
import { Board } from './Board'
import { BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'

/** Warum ist die Figur auf `sq` zu gewinnen? Rein aus Angreifern, Verteidigern und Figurenwert. */
export function whyHanging(fen: string, sq: Square): string {
  const c = new Chess(fen, { skipValidation: true })
  const p = c.get(sq)!
  const enemy = p.color === 'w' ? 'b' : 'w'
  const def = c.attackers(sq, p.color).length
  const att = c.attackers(sq, enemy)
  const name = `${PIECE[p.type].name} ${sq}`
  if (def === 0) return `${name}: angegriffen und von niemandem gedeckt.`
  const cheapest = att.map((s) => c.get(s)!.type).sort((a, b) => PIECE[a].value - PIECE[b].value)[0]
  if (cheapest && PIECE[cheapest].value < PIECE[p.type].value) return `${name}: gedeckt, aber ${PIECE[cheapest].nom} greift an und ist weniger wert.`
  return `${name}: ${att.length} Angreifer gegen ${def} Verteidiger.`
}

/** Stellung antippen: Welche Figuren einer Seite sind gerade zu gewinnen? */
export function HangingDrill({ puzzle, side, top, onResult, onNext }: { puzzle: Puzzle; side: 'mine' | 'theirs'; top: React.ReactNode; onResult: (correct: boolean) => void; onNext: () => void }) {
  const start = useMemo(() => puzzleStart(puzzle), [puzzle])
  const fen = start.after
  const me = start.color === 'w' ? 'b' : 'w'
  const target = side === 'mine' ? me : start.color
  const solution = useMemo(() => hangingSquares(fen, target) ?? [], [fen, target])
  const [picked, setPicked] = useState<Square[]>([])
  const [checked, setChecked] = useState(false)
  const right = solution.length === picked.length && solution.every((s) => picked.includes(s))

  const check = () => {
    setChecked(true)
    play(right ? 'good' : 'bad')
    onResult(right)
  }
  useKeys({ Enter: checked ? onNext : check })

  const marks: Record<string, 'good' | 'bad' | 'hint'> = {}
  for (const s of picked) marks[s] = checked ? (solution.includes(s) ? 'good' : 'bad') : 'hint'
  if (checked) for (const s of solution) marks[s] ??= 'hint'

  const wrongPicks = picked.filter((s) => !solution.includes(s))
  const missed = solution.filter((s) => !picked.includes(s))
  return (
    <BoardLayout
      top={top}
      board={
        <Board
          fen={fen}
          orientation={me}
          lastMove={[start.from, start.to]}
          marks={marks}
          onSquare={(sq) => {
            if (checked || !new Chess(fen).get(sq)) return
            setPicked((p) => (p.includes(sq) ? p.filter((x) => x !== sq) : [...p, sq]))
          }}
        />
      }
    >
      <div>
        <p className="text-lg font-bold">{side === 'mine' ? 'Welche deiner Figuren hängen?' : 'Was kannst du sofort gewinnen?'}</p>
        <p className="text-muted">
          Du spielst {colorName(me)}. Tippe alle {side === 'mine' ? 'eigenen' : 'gegnerischen'} Figuren und Bauern an, die mit Gewinn geschlagen werden können. Vielleicht ist es auch keine.
        </p>
      </div>
      {checked && (
        <Note tone={right ? 'good' : 'bad'} title={right ? 'Alles gefunden' : missed.length ? `${missed.length} übersehen` : 'Nicht alles davon hängt'}>
          {solution.map((s) => <p key={s}>{whyHanging(fen, s)}</p>)}
          {wrongPicks.map((s) => <p key={s}>{PIECE[new Chess(fen).get(s)!.type].name} {s}: nicht mit Gewinn zu schlagen.</p>)}
          {solution.length === 0 && <p>Hier hängt nichts.</p>}
        </Note>
      )}
      {checked ? <Button variant="primary" onClick={onNext}>Weiter</Button> : <Button variant="primary" onClick={check}>{picked.length ? `Prüfen (${picked.length} markiert)` : 'Es hängt nichts'}</Button>}
    </BoardLayout>
  )
}

/** Eignet sich die Stellung? Es soll meistens, aber nicht immer etwas hängen. */
export function hangingCount(p: Puzzle, side: 'mine' | 'theirs'): number {
  const s = puzzleStart(p)
  return hangingSquares(s.after, side === 'mine' ? (s.color === 'w' ? 'b' : 'w') : s.color)?.length ?? -1
}

export interface Threat { square: Square; gain: number; text: string }
/** Was könnte der Gegner schlagen, wenn er jetzt am Zug wäre? */
export function threats(fen: string, me: 'w' | 'b'): Threat[] {
  const f = withTurn(fen, me === 'w' ? 'b' : 'w')
  if (!f) return []
  const best = new Map<Square, Threat>()
  for (const m of new Chess(f).moves({ verbose: true })) {
    if (!m.captured) continue
    const gain = captureGain(m)
    if (gain > (best.get(m.to)?.gain ?? 0)) best.set(m.to, { square: m.to, gain, text: whyHanging(fen, m.to) })
  }
  return [...best.values()]
}
