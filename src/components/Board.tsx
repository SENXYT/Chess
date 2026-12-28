import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Chessground } from '@lichess-org/chessground'
import type { Api } from '@lichess-org/chessground/api'
import type { DrawShape } from '@lichess-org/chessground/draw'
import type { Key } from '@lichess-org/chessground/types'
import { castleTarget, Chess, legalDests, longColor, turnOf, tryMove, type Color, type Move, type PieceSymbol, type Square } from '../lib/chess'
import type { MoveClass } from '../lib/db'
import { play } from '../lib/sound'
import { ClassBadge } from './Moves'

export interface Arrow { from: string; to?: string; color?: 'green' | 'red' | 'blue' | 'yellow'; label?: string }

interface Props {
  fen: string
  orientation: Color
  /** Farbe, die gezogen werden darf; null = Brett nur zum Ansehen */
  movable?: Color | null
  lastMove?: [string, string] | null
  /** Muss der Zug erst geprüft werden, ein Promise zurückgeben: So lange bleibt die Figur auf dem neuen Feld stehen. */
  onMove?: (m: Move) => void | Promise<void>
  /** Felder antippen statt ziehen (z. B. hängende Figuren markieren) */
  onSquare?: (sq: Square) => void
  arrows?: Arrow[]
  marks?: Record<string, 'good' | 'bad' | 'hint'>
  /** Zeichen für die Art des Zuges an der Ecke des Zielfelds */
  /** Buchstaben und Zahlen am Rand zeigen (Standard: ja) */
  coords?: boolean
  badge?: { square: Square; cls: MoveClass }
  label?: string
}

const PROMO: { p: PieceSymbol; role: string; name: string }[] = [
  { p: 'q', role: 'queen', name: 'Dame' },
  { p: 'r', role: 'rook', name: 'Turm' },
  { p: 'b', role: 'bishop', name: 'Läufer' },
  { p: 'n', role: 'knight', name: 'Springer' },
]

export function Board({ fen, orientation, movable = null, lastMove, onMove, onSquare, arrows, marks, badge, coords = true, label }: Props) {
  const host = useRef<HTMLDivElement>(null)
  const api = useRef<Api | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [nonce, setNonce] = useState(0)
  const fenRef = useRef(fen)
  const cb = useRef({ onMove, onSquare })
  cb.current = { onMove, onSquare }
  /** Gerade gespielter Zug, über den die Übung noch entscheidet */
  const hold = useRef<Move | null>(null)
  /** Zielfeld unter dem Finger. Gezogen wird erst beim Loslassen auf demselben Feld. */
  const [aim, setAim] = useState<{ sq: Square; over: boolean } | null>(null)

  const commit = (from: Square, to: Square, promotion?: PieceSymbol) => {
    const m = tryMove(fenRef.current, from + to + (promotion ?? ''))
    // Danach immer mit der Vorgabe abgleichen: Nimmt die Übung den Zug nicht an, geht die Figur zurück.
    const settle = () => {
      if (hold.current === m) hold.current = null
      setNonce((n) => n + 1)
    }
    const r = m && cb.current.onMove?.(m)
    if (r instanceof Promise) {
      hold.current = m
      setNonce((n) => n + 1)
      void r.finally(settle)
    } else settle()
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
      // Gleich richtig aufbauen: Sonst startet jedes neue Brett mit der Grundstellung, und die Figuren fliegen erst an ihren Platz.
      fen,
      orientation: longColor(orientation),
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

  // Chessground zieht schon beim Aufsetzen des Fingers. Hier zählt erst das Loslassen: Wer wegzieht, zieht nicht.
  useEffect(() => {
    const el = host.current!
    let target: Square | null = null
    const at = (e: MouseEvent | TouchEvent): Square | undefined => {
      const p = 'changedTouches' in e ? e.changedTouches[0] : e
      return p && (api.current?.getKeyAtDomPos([p.clientX, p.clientY]) as Square | undefined)
    }
    const down = (e: MouseEvent | TouchEvent) => {
      // Chessground merkt sich seine Lage. Ist darüber Text gewachsen, träfe das Antippen sonst das falsche Feld.
      api.current?.state.dom.bounds.clear()
      if (target) { // zweiter Finger oder Doppelereignis: abbrechen
        e.stopPropagation()
        return stop()
      }
      if ('button' in e ? e.button !== 0 || e.shiftKey : e.touches.length > 1) return
      const st = api.current?.state
      const sq = at(e)
      if (!st?.selected || !sq || !st.movable.dests?.get(st.selected)?.includes(sq as Key)) return
      e.stopPropagation()
      if (e.cancelable) e.preventDefault()
      target = sq
      setAim({ sq, over: true })
    }
    const move = (e: MouseEvent | TouchEvent) => {
      if (target) setAim({ sq: target, over: at(e) === target })
    }
    const stop = () => {
      target = null
      setAim(null)
    }
    const up = (e: MouseEvent | TouchEvent) => {
      if (!target) return
      const go = at(e) === target ? target : null
      stop()
      if (go) api.current?.selectSquare(go as Key)
    }
    // König weit zur Seite gezogen: Rochade, auch wenn er auf dem Turm, daneben oder neben dem Brett landet
    const castle = (e: MouseEvent | TouchEvent) => {
      const a = api.current
      const cur = a?.state.draggable.current
      if (!a || !cur?.started) return
      const king = cur.orig as Square
      const p = 'changedTouches' in e ? e.changedTouches[0] : e
      if (!p || !a.state.movable.dests?.get(king)) return
      const sq = at(e)
      if (sq && a.state.movable.dests.get(king)!.includes(sq as Key)) return // normaler Zug
      const size = a.state.dom.bounds().width / 8
      const side = a.state.orientation === 'white' ? 1 : -1
      const to = castleTarget(fenRef.current, king, (side * (p.clientX - cur.origPos[0])) / size, (side * (cur.origPos[1] - p.clientY)) / size)
      if (!to) return
      if (e.cancelable) e.preventDefault()
      // Die Figur ist schon in der Hand, sie soll nicht noch einmal losfliegen
      a.cancelMove()
      a.state.animation.enabled = false
      a.selectSquare(king as Key)
      a.selectSquare(to as Key)
      a.state.animation.enabled = true
    }
    document.addEventListener('mouseup', castle, { capture: true })
    document.addEventListener('touchend', castle, { capture: true, passive: false })
    const doc = [['mousemove', move], ['touchmove', move], ['mouseup', up], ['touchend', up], ['touchcancel', stop]] as const
    el.addEventListener('mousedown', down, { capture: true })
    el.addEventListener('touchstart', down, { capture: true, passive: false })
    doc.forEach(([n, f]) => document.addEventListener(n, f as EventListener))
    return () => {
      el.removeEventListener('mousedown', down, { capture: true })
      el.removeEventListener('touchstart', down, { capture: true })
      document.removeEventListener('mouseup', castle, { capture: true })
      document.removeEventListener('touchend', castle, { capture: true })
      doc.forEach(([n, f]) => document.removeEventListener(n, f as EventListener))
    }
  }, [])

  const dests = useMemo(() => (movable && movable === turnOf(fen) ? legalDests(fen) : new Map<Square, Square[]>()), [fen, movable])

  useLayoutEffect(() => {
    const a = api.current
    if (!a) return
    const stale = fenRef.current !== fen
    fenRef.current = fen
    if (stale) {
      setPromo(null)
      hold.current = null
    }
    const held = hold.current
    const show = held?.after ?? fen
    const color = turnOf(show)
    const check = new Chess(show, { skipValidation: true }).isCheck()
    a.set({
      fen: show,
      orientation: longColor(orientation),
      turnColor: longColor(color),
      check: check ? longColor(color) : false,
      lastMove: held ? [held.from as Key, held.to as Key] : lastMove ? (lastMove as Key[]) : [],
      viewOnly: false,
      selectable: { enabled: true },
      movable: { color: movable ? longColor(movable) : undefined, dests: (held ? new Map() : dests) as unknown as Map<Key, Key[]> },
      highlight: { custom: new Map(Object.entries(marks ?? {}).map(([k, v]) => [k as Key, `mark-${v}`])) },
    })
    if (onSquare) a.selectSquare(null)
  }, [fen, orientation, movable, lastMove?.[0], lastMove?.[1], dests, marks, nonce, onSquare])

  useLayoutEffect(() => {
    api.current?.setAutoShapes((arrows ?? []).map((s): DrawShape => ({ orig: s.from as Key, dest: s.to as Key | undefined, brush: s.color ?? 'green', ...(s.label ? { label: { text: s.label } } : {}) })))
  }, [arrows])

  const promoColor = turnOf(fen)
  return (
    <div className={`board ${coords ? '' : 'no-coords'}`} role="group" aria-label={label ?? 'Schachbrett'} data-fen={fen} data-orientation={orientation}>
      <div ref={host} />
      {aim && <span aria-hidden className={`aim ${aim.over ? 'aim-on' : ''}`} style={aimStyle(aim.sq, orientation)} />}
      {badge && <span className="badge" style={aimStyle(badge.square, orientation)}><ClassBadge c={badge.cls} /></span>}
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

function aimStyle(sq: Square, o: Color) {
  const f = sq.charCodeAt(0) - 97
  const r = Number(sq[1]) - 1
  return { left: `${(o === 'w' ? f : 7 - f) * 12.5}%`, top: `${(o === 'w' ? 7 - r : r) * 12.5}%` }
}

export function PieceIcon({ type, color }: { type: PieceSymbol; color: Color }) {
  const role = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }[type]
  return (
    <span className="cg-wrap piece-inline" aria-hidden>
      <piece className={`${role} ${longColor(color)}`} />
    </span>
  )
}
