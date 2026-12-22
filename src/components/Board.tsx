import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { Chess, legalDests, longColor, turnOf, tryMove, type Color, type Move, type PieceSymbol, type Square } from '../lib/chess'
import { play } from '../lib/sound'

export interface Arrow { from: string; to?: string; color?: 'green' | 'red' | 'blue' | 'yellow' }

interface Props {
  fen: string
  orientation: Color
  /** Farbe, die gezogen werden darf; null = Brett nur zum Ansehen */
  movable?: Color | null
  lastMove?: [string, string] | null
  onMove?: (m: Move) => void
  /** Felder antippen statt ziehen (z. B. hängende Figuren markieren) */
  onSquare?: (sq: Square) => void
  arrows?: Arrow[]
  marks?: Record<string, 'good' | 'bad' | 'hint'>
  label?: string
}

const PROMO: { p: PieceSymbol; role: string; name: string }[] = [
  { p: 'q', role: 'queen', name: 'Dame' },
  { p: 'r', role: 'rook', name: 'Turm' },
  { p: 'b', role: 'bishop', name: 'Läufer' },
  { p: 'n', role: 'knight', name: 'Springer' },
]

export function Board({ fen, orientation, movable = null, lastMove, onMove, onSquare, arrows, marks, label }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [nonce, setNonce] = useState(0)
  const fenRef = useRef(fen)
  const cb = useRef({ onMove, onSquare })
  cb.current = { onMove, onSquare }

  const commit = (from: Square, to: Square, promotion?: PieceSymbol) => {
    const m = tryMove(fenRef.current, from + to + (promotion ?? ''))
    // Danach immer mit der Vorgabe abgleichen: Nimmt die Übung den Zug nicht an, springt die Figur zurück.
    setNonce((n) => n + 1)
    if (m) cb.current.onMove?.(m)
  }

  const after = (orig: Key, dest: Key) => {
    const from = orig as Square
    const to = dest as Square
    const piece = new Chess(fenRef.current).get(from)
    if (piece?.type === 'p' && (to[1] === '8' || to[1] === '1')) setPromo({ from, to })
    else commit(from, to)
  }
  const afterRef = useRef(after)
  afterRef.current = after

  useLayoutEffect(() => {
    const a = Chessground(host.current!, {
      animation: { enabled: true, duration: 180 },
      highlight: { lastMove: true, check: true },
      premovable: { enabled: false },
      drawable: { enabled: true, eraseOnMovablePieceClick: true },
      draggable: { enabled: true, showGhost: true, autoDistance: true },
      movable: { free: false, showDests: true, rookCastle: true, events: { after: (o, d) => afterRef.current(o, d) } },
      events: {
        select: (k) => cb.current.onSquare?.(k as Square),
        move: (_o, _d, captured) => play(captured ? 'capture' : 'move'),
      },
    })
    api.current = a
    return () => a.destroy()
  }, [])

  const dests = useMemo(() => (movable && movable === turnOf(fen) ? legalDests(fen) : new Map<Square, Square[]>()), [fen, movable])

  useLayoutEffect(() => {
    const a = api.current
    if (!a) return
    const stale = fenRef.current !== fen
    fenRef.current = fen
    if (stale) setPromo(null)
    const color = turnOf(fen)
    const check = new Chess(fen, { skipValidation: true }).isCheck()
    a.set({
      fen,
      orientation: longColor(orientation),
      turnColor: longColor(color),
      check: check ? longColor(color) : false,
      lastMove: lastMove ? (lastMove as Key[]) : [],
      viewOnly: false,
      selectable: { enabled: true },
      movable: { color: movable ? longColor(movable) : undefined, dests: dests as unknown as Map<Key, Key[]> },
      highlight: { custom: new Map(Object.entries(marks ?? {}).map(([k, v]) => [k as Key, `mark-${v}`])) },
    })
    if (onSquare) a.selectSquare(null)
  }, [fen, orientation, movable, lastMove?.[0], lastMove?.[1], dests, marks, nonce, onSquare])

  useLayoutEffect(() => {
    api.current?.setAutoShapes((arrows ?? []).map((s): DrawShape => ({ orig: s.from as Key, dest: s.to as Key | undefined, brush: s.color ?? 'green' })))
  }, [arrows])

  const promoColor = turnOf(fen)
  return (
    <div className="board" role="group" aria-label={label ?? 'Schachbrett'} data-fen={fen} data-orientation={orientation}>
      <div ref={host} />
      {promo && (
        <div
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/45"
          role="dialog"
          aria-label="Umwandlung: Figur wählen"
          onClick={() => {
            setPromo(null)
            setNonce((n) => n + 1)
          }}
        >
          <div className="promo flex gap-1 rounded-xl bg-surface p-2 shadow-xl">
            {PROMO.map((x) => (
              <button
                key={x.p}
                aria-label={x.name}
                autoFocus={x.p === 'q'}
                className="h-[19vw] max-h-20 w-[19vw] max-w-20 rounded-lg bg-[var(--bd)] p-1 hover:brightness-110"
                onClick={(e) => {
                  e.stopPropagation()
                  setPromo(null)
                  commit(promo.from, promo.to, x.p)
                }}
              >
                <span className="cg-wrap block h-full w-full">
                  <piece className={`${x.role} ${longColor(promoColor)}`} />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function PieceIcon({ type, color }: { type: PieceSymbol; color: Color }) {
  const role = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[type]
  return (
    <span className="cg-wrap piece-inline" aria-hidden>
      <piece className={`${role} ${longColor(color)}`} />
    </span>
  )
}
