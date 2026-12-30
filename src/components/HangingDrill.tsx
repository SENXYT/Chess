import { useMemo, useState } from 'react'
import { Chess, PIECE, type Color, type Square } from '../lib/chess'
import { captureGain, hangingSquares, withTurn } from '../lib/facts'
import type { Puzzle } from '../lib/db'
import { puzzleStart } from '../lib/puzzles'
import { play } from '../lib/sound'
import { cap, pieceOf } from '../lib/words'
import { Board } from './Board'
import { CoachNote } from './Coach'
import { pickSide, Task, wrongSide } from './Task'
import { Actions, BoardLayout, Button } from './ui'
import { useKeys } from './useKeys'

/** Warum ist die Figur auf `sq` zu gewinnen? Rein aus Angreifern, Verteidigern und Figurenwert. `me` = wer liest, für „dein“ und „gegnerisch“. */
export function whyHanging(fen: string, sq: Square, me: Color): string {
  const c = new Chess(fen, { skipValidation: true })
  const p = c.get(sq)!
  const enemy = p.color === 'w' ? 'b' : 'w'
  const def = c.attackers(sq, p.color).length
  const name = whose(c, sq, me)
  if (def === 0) return `${name}: angegriffen und von niemandem gedeckt.`
  // Nur wer wirklich schlagen darf, zählt: Eine gefesselte Figur greift hier nicht an.
  const att = takers(fen, sq, enemy)
  const cheapest = att.map((s) => c.get(s)!.type).sort((a, b) => PIECE[a].value - PIECE[b].value)[0]
  if (cheapest && PIECE[cheapest].value < PIECE[p.type].value) return `${name}: gedeckt, aber ${PIECE[cheapest].nom} greift an und ist weniger wert.`
  if (att.length > def) return `${name}: ${att.length} Angreifer gegen ${def} Verteidiger.`
  return `${name}: Auch wenn zurückgeschlagen wird, geht hier etwas verloren.`
}
/** Von welchen Feldern `color` auf `sq` schlagen darf */
function takers(fen: string, sq: Square, color: Color): Square[] {
  const f = withTurn(fen, color)
  return f ? [...new Set(new Chess(f).moves({ verbose: true }).filter((m) => m.captured && m.to === sq).map((m) => m.from))] : []
}

const at = (c: Chess, s: Square) => `${PIECE[c.get(s)!.type].name} auf ${s}`
/** „Dein Turm auf h4“, „Die gegnerische Dame auf e6“ */
const whose = (c: Chess, s: Square, me: Color) => `${cap(pieceOf(c.get(s)!.type, c.get(s)!.color, me, 'nom'))} auf ${s}`

/** Warum ist auf `sq` nichts zu gewinnen? */
export function whySafe(fen: string, sq: Square, me: Color): string {
  const c = new Chess(fen, { skipValidation: true })
  const p = c.get(sq)!
  const def = c.attackers(sq, p.color)
  const att = c.attackers(sq, p.color === 'w' ? 'b' : 'w')
  if (p.type === 'k') return `${whose(c, sq, me)}: Ein König wird nie geschlagen.`
  if (!att.length) return `${whose(c, sq, me)}: ${def.length ? 'wird gerade nicht angegriffen.' : 'ist zwar ungedeckt, wird aber gerade nicht angegriffen.'}`
  if (!def.length) return `${whose(c, sq, me)}: wird angegriffen, aber ${takers(fen, sq, p.color === 'w' ? 'b' : 'w').length ? 'Schlagen lohnt sich nicht' : 'der Angreifer darf gerade nicht schlagen'}.`
  return `${whose(c, sq, me)}: ist gedeckt (${def.map((s) => at(c, s)).join(', ')}). Schlagen lohnt sich nicht.`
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
  const [other, setOther] = useState(false)
  const asked = pickSide(target, side === 'mine')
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
  const question = side === 'mine' ? 'Welche deiner Figuren kann der Gegner schlagen?' : 'Welche gegnerischen Figuren kannst du schlagen?'
  return (
    <BoardLayout
      top={top}
      task={!checked && (
        <Task title={question} say={question} side={asked} flash={other && !checked ? { tone: 'warn', text: wrongSide(asked) } : undefined}>
          <p>Bauern zählen mit. Es zählt nur, was {side === 'mine' ? 'er' : 'du'} mit Gewinn schlagen {side === 'mine' ? 'könnte' : 'kannst'}. Vielleicht ist es auch nichts.</p>
        </Task>
      )}
      board={
        <Board
          fen={fen}
          orientation={me}
          lastMove={[start.from, start.to]}
          marks={marks}
          onSquare={(sq) => {
            const p = new Chess(fen).get(sq)
            if (checked || !p) return
            setOther(p.color !== target)
            if (p.color !== target) return
            setPicked((p) => (p.includes(sq) ? p.filter((x) => x !== sq) : [...p, sq]))
          }}
        />
      }
    >
      {checked && <p className="-mb-1 text-muted">{question}</p>}
      {checked && (
        <CoachNote line={right ? 'richtig' : 'falsch'} seed={fen} tone={right ? 'good' : 'bad'} title={right ? 'Alles gefunden' : missed.length ? `${missed.length} übersehen` : 'Nicht alles davon hängt'}>
          {solution.map((s) => <p key={s}>{whyHanging(fen, s, me)}</p>)}
          {wrongPicks.map((s) => <p key={s}>{whySafe(fen, s, me)}</p>)}
          {solution.length === 0 && <p>Hier hängt nichts.</p>}
        </CoachNote>
      )}
      <Actions>{checked ? <Button variant="primary" onClick={onNext}>Weiter</Button> : <Button variant="primary" onClick={check}>{picked.length ? `Prüfen (${picked.length} markiert)` : 'Keine davon'}</Button>}</Actions>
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
    if (gain > (best.get(m.to)?.gain ?? 0)) best.set(m.to, { square: m.to, gain, text: whyHanging(fen, m.to, me) })
  }
  return [...best.values()]
}
