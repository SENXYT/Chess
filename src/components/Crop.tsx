import type { Picture } from '../data/bilder'
import { longColor } from '../lib/chess'
import { useEffect, useState } from 'react'
import { at, busiest, placed, tall, type View } from '../lib/crop'

const ROLE: Record<string, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

/** Wichtige Felder eines Bilds: Sie sollen im Ausschnitt zu sehen sein. */
const important = (p: Picture) => [...(p.arrows ?? []).flatMap((a) => [a.from, a.to]), ...(p.marks ?? []), ...(p.focus ?? [])]

/** Bild über die ganze Höhe neben dem Text. Am iPad ist der Platz schmaler als hoch: Dann kommen Reihen dazu, damit seitlich nichts abgeschnitten wird. */
export function TallCrop({ picture: p, cols = 5 }: { picture: Picture; cols?: number }) {
  const [box, setBox] = useState<HTMLElement | null>(null)
  const [ratio, setRatio] = useState(1)
  useEffect(() => {
    if (!box) return
    const o = new ResizeObserver(() => box.clientWidth && setRatio(box.clientHeight / box.clientWidth))
    o.observe(box)
    return () => o.disconnect()
  }, [box])
  const { view, rows, bottom } = tall(p.fen, cols, ratio, p.side ?? 'w', important(p))
  return (
    <div ref={setBox} className={`flex h-full flex-col overflow-hidden ${bottom ? 'justify-end' : ''}`}>
      <Crop picture={p} view={view} cols={cols} rows={rows} className="shrink-0" />
    </div>
  )
}

/** Ausschnitt einer echten Stellung als Bild. Nimmt Brettfarbe und Figuren aus den Einstellungen. */
export function Crop({ picture: p, view, cols = 4, rows = 3, className = '' }: { picture: Picture; /** ohne Angabe: dort, wo am meisten los ist */ view?: [x: number, y: number]; cols?: number; rows?: number; className?: string }) {
  const side = p.side ?? 'w'
  const v: View = view ? { x: view[0], y: view[1], cols, rows } : busiest(p.fen, cols, rows, side, important(p))
  const box = (x: number, y: number) => ({ left: `${((x - v.x) / cols) * 100}%`, top: `${((y - v.y) / rows) * 100}%`, width: `${100 / cols}%`, height: `${100 / rows}%` })
  const inside = (q: { x: number; y: number }) => q.x >= v.x && q.x < v.x + cols && q.y >= v.y && q.y < v.y + rows
  const dark = Array.from({ length: cols * rows }, (_, i) => [i % cols, Math.floor(i / cols)] as const).filter(([x, y]) => (x + y + v.x + v.y) % 2).map(([x, y]) => `M${x} ${y}h1v1h-1z`).join('')
  return (
    <span
      role="img"
      aria-label={p.label}
      className={`crop cg-wrap ${className}`}
      style={{ aspectRatio: `${cols} / ${rows}`, overflow: 'hidden' }}
    >
      <svg viewBox={`0 0 ${cols} ${rows}`} preserveAspectRatio="none" shapeRendering="crispEdges" className="absolute inset-0 h-full w-full"><path d={dark} fill="var(--bd)" /></svg>
      {(p.marks ?? []).map((m) => ({ m, q: at(m, side) })).filter(({ q }) => inside(q)).map(({ m, q }) => <span key={m} className="absolute bg-[#3f9d66]/65" style={box(q.x, q.y)} />)}
      {placed(p.fen, side).filter(inside).map((m) => <piece key={`${m.x}${m.y}`} className={`${ROLE[m.type]} ${longColor(m.color)}`} style={box(m.x, m.y)} />)}
      {p.arrows && (
        <svg viewBox={`${v.x} ${v.y} ${cols} ${rows}`} className="absolute inset-0 z-[3] h-full w-full">
          {p.arrows.map((a) => {
            const s = at(a.from, side), t = at(a.to, side)
            const len = Math.hypot(t.x - s.x, t.y - s.y), ux = (t.x - s.x) / len, uy = (t.y - s.y) / len
            const pt = (q: { x: number; y: number }, along: number, across = 0) => [q.x + 0.5 + ux * along - uy * across, q.y + 0.5 + uy * along + ux * across]
            return (
              <polygon
                key={a.from + a.to}
                fill={a.bad ? '#c0281f' : '#1b7a47'}
                opacity="0.88"
                points={[pt(s, 0.38, 0.08), pt(t, -0.62, 0.08), pt(t, -0.62, 0.21), pt(t, -0.28), pt(t, -0.62, -0.21), pt(t, -0.62, -0.08), pt(s, 0.38, -0.08)].map((q) => q.map((n) => n!.toFixed(3)).join(',')).join(' ')}
              />
            )
          })}
        </svg>
      )}
    </span>
  )
}
