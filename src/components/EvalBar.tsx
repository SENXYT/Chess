import type { ReactNode } from 'react'
import type { Color } from '../lib/chess'
import type { BarValue } from '../lib/comment'
import { describeScore, formatScore, winPercent, type Score } from '../lib/eval'

/** Waagerechter Balken, Bewertung aus Sicht von Weiß. */
export function EvalBar({ score }: { score: Score | null }) {
  const w = score ? winPercent(score) : 50
  return (
    <div className="flex items-center gap-2" role="img" aria-label={score ? `Bewertung ${formatScore(score)}: ${describeScore(score)}` : 'Bewertung wird berechnet'}>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full border border-ink/40 bg-[#2a2622]">
        <div className="h-full bg-white transition-[width] duration-300" style={{ width: `${w}%` }} />
      </div>
      <span className="min-w-14 text-right text-sm font-bold tabular-nums">{score ? formatScore(score) : '…'}</span>
    </div>
  )
}

/** Brett mit senkrechtem Balken links daneben. Die eigene Farbe ist unten, wie auf dem Brett. `null`: keine Bewertung, der Balken bleibt leer. */
export function BoardWithEval({ value: v, orientation, children }: { value: BarValue | null; orientation: Color; children: ReactNode }) {
  // Die Zahl steht am Ende der Seite, die besser steht, und immer auf deren Farbe.
  const white = !!v && v.white >= 50
  return (
    <div className="flex lg:gap-2">
      <div role="img" aria-label={v ? `Bewertung: ${v.words}` : 'Noch keine Bewertung'} className={`relative w-5.5 shrink-0 overflow-hidden lg:w-6 lg:rounded-sm ${v ? 'bg-[#2a2622]' : 'bg-sunken'}`}>
        {v && (
          <>
            <div className={`absolute inset-x-0 bg-[#f6f1e8] transition-[height] duration-300 ${orientation === 'w' ? 'bottom-0' : 'top-0'}`} style={{ height: `${v.white}%` }} />
            <span className={`absolute inset-x-0 text-center text-[0.6875rem] font-bold leading-5 tabular-nums tracking-tight ${white ? 'text-[#2a2622]' : 'text-white'} ${white === (orientation === 'w') ? 'bottom-0' : 'top-0'}`}>{v.short}</span>
          </>
        )}
        <span aria-hidden className="absolute inset-x-0 top-1/2 h-0.5 -translate-y-1/2 bg-[#8d8172]" />
        <span aria-hidden className="absolute inset-0 border border-[#8d8172] lg:rounded-sm" />
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  )
}
