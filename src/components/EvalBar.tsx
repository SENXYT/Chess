import { describeScore, formatScore, winPercent, type Score } from '../lib/eval'

/** Waagerechter Balken, Bewertung aus Sicht von Weiß. */
export function EvalBar({ score }: { score: Score | null }) {
  const w = score ? winPercent(score) : 50
  return (
    <div className="flex items-center gap-2" role="img" aria-label={score ? `Bewertung ${formatScore(score)}: ${describeScore(score)}` : 'Bewertung wird berechnet'}>
      <div className="h-3 flex-1 overflow-hidden rounded-full border border-line bg-[#24363a]">
        <div className="h-full bg-[#fbfaf5] transition-[width] duration-300" style={{ width: `${w}%` }} />
      </div>
      <span className="min-w-14 text-right text-sm font-bold tabular-nums">{score ? formatScore(score) : '…'}</span>
    </div>
  )
}
