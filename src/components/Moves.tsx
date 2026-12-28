import { useEffect, useRef } from 'react'
import { longColor, type Move } from '../lib/chess'
import type { MoveClass } from '../lib/db'
import { CLASS_INFO } from '../lib/eval'
import { moveWords } from '../lib/words'

const ROLE = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' } as const

/** Ein Zug als Bild: Figur + Zielfeld. Der volle Satz steht für Vorleseprogramme dabei. */
export function MoveIcon({ m }: { m: Move }) {
  return (
    <span className="inline-flex items-center whitespace-nowrap">
      <span className="sr-only">{moveWords(m)}</span>
      <span aria-hidden className="inline-flex items-center">
        <span className="cg-wrap piece-text"><piece className={`${ROLE[m.piece]} ${longColor(m.color)}`} /></span>
        {m.captured && <span className="px-px text-sm">×</span>}
        {m.captured && <span className="cg-wrap piece-text opacity-60"><piece className={`${ROLE[m.captured]} ${longColor(m.color === 'w' ? 'b' : 'w')}`} /></span>}
        {m.san.startsWith('O-O') ? 'Rochade' : m.to}
        {m.san.endsWith('#') ? ' Matt' : ''}
      </span>
    </span>
  )
}

const TONE = { good: 'bg-good text-surface', warn: 'bg-warn text-surface', bad: 'bg-bad text-surface', muted: 'bg-muted text-surface', top: 'bg-accent text-accent-ink' } as const
export function ClassBadge({ c }: { c: MoveClass }) {
  const i = CLASS_INFO[c]
  return <span aria-hidden className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold leading-none ${TONE[i.tone]}`}>{i.mark}</span>
}

/** Zugliste zum Antippen. Mit `classes` bekommen auffällige Züge ihr Zeichen. */
export function MoveList({ moves, ply, onSelect, classes }: { moves: Move[]; ply: number; onSelect: (ply: number) => void; classes?: MoveClass[] }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Nur innerhalb der Liste rollen, nicht die ganze Seite
    const el = box.current?.querySelector<HTMLElement>('[aria-current="true"]')
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2
  }, [ply])
  return (
    <div ref={box} className="relative flex max-h-56 flex-wrap gap-1 overflow-y-auto" role="group" aria-label="Zugliste">
      {moves.map((m, i) => {
        const c = classes?.[i]
        const show = c && !['best', 'excellent', 'good', 'book'].includes(c)
        return (
          <button key={i} onClick={() => onSelect(i + 1)} aria-current={i + 1 === ply} className={`inline-flex min-h-10 items-center gap-1 rounded-lg px-1.5 tabular-nums ${i + 1 === ply ? 'bg-accent-soft font-bold ring-2 ring-accent' : 'hover:bg-accent-soft'}`}>
            {(m.color === 'w' || i === 0) && <span className="text-sm text-muted">{m.before.split(' ')[5]}.</span>}
            <MoveIcon m={m} />
            {show && <><ClassBadge c={c} /><span className="sr-only">{CLASS_INFO[c].name}</span></>}
          </button>
        )
      })}
    </div>
  )
}

/** Zugfolge in einer Zeile zum Wischen, daneben Pfeile für einzelne Züge */
export function MoveStrip({ moves, ply, onSelect, classes, arrows = true }: { moves: Move[]; ply: number; onSelect: (ply: number) => void; classes?: MoveClass[]; /** aus, wenn die Seite eigene große Knöpfe dafür hat */ arrows?: boolean }) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const b = box.current, el = b?.querySelector<HTMLElement>('[aria-current="true"]')
    if (b) b.scrollLeft = el ? el.offsetLeft - b.clientWidth / 2 + el.clientWidth / 2 : 0
  }, [ply])
  const arrow = 'inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-sunken text-lg text-ink hover:bg-line disabled:opacity-40'
  return (
    <div className="flex items-center gap-1">
      {arrows && <button type="button" aria-label="Zug zurück" disabled={ply === 0} onClick={() => onSelect(ply - 1)} className={arrow}>◀</button>}
      <div ref={box} role="group" aria-label="Zugliste" className="relative flex min-w-0 flex-1 gap-1 overflow-x-auto rounded-lg bg-sunken p-1 [scrollbar-width:none]">
        {moves.map((m, i) => {
          const c = classes?.[i]
          const show = c && !['best', 'excellent', 'good', 'book'].includes(c)
          return (
            <button key={i} type="button" onClick={() => onSelect(i + 1)} aria-current={i + 1 === ply} className={`inline-flex min-h-9 shrink-0 items-center gap-1 rounded-md px-1.5 tabular-nums ${i + 1 === ply ? 'bg-surface font-bold ring-2 ring-inset ring-accent' : 'hover:bg-surface'}`}>
              {(m.color === 'w' || i === 0) && <span className="text-sm text-muted">{m.before.split(' ')[5]}.</span>}
              <MoveIcon m={m} />
              {show && <><ClassBadge c={c} /><span className="sr-only">{CLASS_INFO[c].name}</span></>}
            </button>
          )
        })}
      </div>
      {arrows && <button type="button" aria-label="Zug vor" disabled={ply === moves.length} onClick={() => onSelect(ply + 1)} className={arrow}>▶</button>}
    </div>
  )
}
