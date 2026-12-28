import { useRef, useState, type PointerEvent } from 'react'

export interface Point { label: string; y: number }

/** Schlichte Verlaufslinie mit einer Reihe. Antippen/Überfahren zeigt den Wert, die Tabelle darunter alle. */
export function LineChart({ points, title, format, min, max, band }: { points: Point[]; title: string; format: (y: number) => string; min?: number; max?: number; band?: { from: number; to: number; label: string } }) {
  const [hover, setHover] = useState<number | null>(null)
  const ref = useRef<SVGSVGElement>(null)
  const W = 640, H = 200, L = 44, R = 12, T = 14, B = 24
  const ys = points.map((p) => p.y)
  const span = Math.max(1, Math.max(...ys) - Math.min(...ys))
  const lo = min ?? Math.floor((Math.min(...ys) - span * 0.15) / 10) * 10
  const hi = max ?? Math.ceil((Math.max(...ys) + span * 0.15) / 10) * 10
  const x = (i: number) => (points.length === 1 ? (L + W - R) / 2 : L + (i / (points.length - 1)) * (W - L - R))
  const y = (v: number) => T + (1 - (v - lo) / Math.max(1, hi - lo)) * (H - T - B)
  const ticks = [lo, (lo + hi) / 2, hi]
  const on = (e: PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    const px = ((e.clientX - b.left) / b.width) * W
    setHover(Math.max(0, Math.min(points.length - 1, Math.round(((px - L) / (W - L - R)) * (points.length - 1)))))
  }
  const h = hover ?? points.length - 1
  const p = points[h]!
  return (
    <figure>
      <figcaption className="mb-1 flex items-baseline justify-between gap-2">
        <span className="font-semibold">{title}</span>
        <span className="text-sm text-muted">{p.label}: <b className="text-ink tabular-nums">{format(p.y)}</b></span>
      </figcaption>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-pan-y" role="img" aria-label={`${title}. Letzter Wert ${format(points.at(-1)!.y)}.`} onPointerMove={on} onPointerDown={on} onPointerLeave={() => setHover(null)}>
        {band && (
          <>
            <rect x={L} width={W - L - R} y={y(band.to)} height={Math.max(2, y(band.from) - y(band.to))} fill="var(--accent-soft)" />
            <text x={W - R - 4} y={y(band.to) + 14} textAnchor="end" fontSize="13" fill="var(--muted)">{band.label}</text>
          </>
        )}
        {ticks.map((t) => (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} stroke="var(--line)" strokeWidth="1" />
            <text x={L - 6} y={y(t) + 4} textAnchor="end" fontSize="13" fill="var(--muted)">{format(t)}</text>
          </g>
        ))}
        {points.length > 1 && <polyline points={points.map((q, i) => `${x(i)},${y(q.y)}`).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />}
        {hover !== null && <line x1={x(h)} x2={x(h)} y1={T} y2={H - B} stroke="var(--muted)" strokeWidth="1" />}
        <circle cx={x(h)} cy={y(p.y)} r="5.5" fill="var(--accent)" stroke="var(--surface)" strokeWidth="2" />
        <text x={L} y={H - 6} fontSize="13" fill="var(--muted)">{points[0]!.label}</text>
        {points.length > 1 && <text x={W - R} y={H - 6} fontSize="13" textAnchor="end" fill="var(--muted)">{points.at(-1)!.label}</text>}
      </svg>
      <details className="text-sm">
        <summary className="cursor-pointer py-1 text-muted">Als Tabelle</summary>
        <div className="max-h-48 overflow-auto">
          <table className="w-full">
            <tbody>{points.map((q, i) => <tr key={i} className="border-t border-line"><td className="py-1">{q.label}</td><td className="text-right tabular-nums">{format(q.y)}</td></tr>)}</tbody>
          </table>
        </div>
      </details>
    </figure>
  )
}

/** Bewertungsverlauf: helle Fläche = Gewinnchance von Weiß. Punkte sind meine Schlüsselmomente. */
export function EvalChart({ wins, ply, moments, onSelect }: { wins: number[]; ply: number; moments: { ply: number; bad: boolean; label: string }[]; onSelect: (ply: number) => void }) {
  const W = 640, H = 120
  const n = Math.max(1, wins.length - 1)
  const x = (i: number) => (i / n) * W
  const y = (w: number) => H - (w / 100) * H
  const ref = useRef<SVGSVGElement>(null)
  const at = (e: PointerEvent) => {
    const b = ref.current!.getBoundingClientRect()
    onSelect(Math.max(0, Math.min(n, Math.round(((e.clientX - b.left) / b.width) * n))))
  }
  return (
    <figure>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="none"
        className="h-24 w-full cursor-pointer touch-pan-y rounded-lg border border-line bg-[#2a2622]"
        role="slider"
        aria-label="Bewertungsverlauf der Partie"
        aria-valuemin={0}
        aria-valuemax={n}
        aria-valuenow={ply}
        aria-valuetext={`Zug ${ply}, Gewinnchance Weiß ${Math.round(wins[ply] ?? 50)} %`}
        onPointerDown={at}
        onPointerMove={(e) => e.buttons > 0 && at(e)}
      >
        <polygon points={`0,${H} ${wins.map((w, i) => `${x(i)},${y(w)}`).join(' ')} ${W},${H}`} fill="#f5f3ef" />
        <line x1="0" x2={W} y1={H / 2} y2={H / 2} stroke="#9a8f80" strokeWidth="1" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
        <line x1={x(ply)} x2={x(ply)} y1="0" y2={H} stroke="#3f9d66" strokeWidth="3" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="relative h-5" aria-hidden>
        {moments.map((m) => (
          <span key={m.ply} className={`absolute -translate-x-1/2 text-xs font-bold ${m.bad ? 'text-bad' : 'text-warn'}`} style={{ left: `${Math.max(2, Math.min(98, ((m.ply + 1) / n) * 100))}%` }}>{m.label}</span>
        ))}
      </div>
      <figcaption className="text-sm text-muted">Hell = Weiß, dunkel = Schwarz. Tippe hinein, um den Zug zu sehen.</figcaption>
    </figure>
  )
}

/** Verlauf auf einen Blick: nur die Linie und der Stand von heute. Die genauen Werte stehen in `LineChart`. */
export function Spark({ values, label }: { values: number[]; label: string }) {
  const W = 348, H = 150, lo = Math.min(...values), span = Math.max(20, Math.max(...values) - lo)
  const pts = values.map((v, i) => [(i / (values.length - 1)) * (W - 12) + 3, H - 14 - ((v - lo) / span) * (H - 30)] as const)
  const [x, y] = pts.at(-1)!
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${label}: von ${Math.round(values[0]!)} auf ${Math.round(values.at(-1)!)}`} className="mt-4 w-full">
      <path d={`M0 ${H - 1}H${W}`} stroke="var(--line)" strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
      <polyline points={pts.map((q) => q.join(',')).join(' ')} fill="none" stroke="var(--accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x} cy={y} r="4" fill="var(--accent)" />
    </svg>
  )
}
