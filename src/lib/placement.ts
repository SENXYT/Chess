import { expected } from './rating'

export const PLACEMENT_COUNT = 15
export interface PlacementAnswer { rating: number; correct: boolean }

/** Nächste Schwierigkeit: sehr leicht beginnen, nach richtigen Lösungen steigern, nach Fehlern etwas zurück. */
export function nextTarget(answers: PlacementAnswer[]): number {
  let t = 400
  for (const a of answers) t = a.correct ? t + 80 : Math.max(400, t - 50)
  return t
}

/**
 * Wahrscheinlichste Stärke aus allen Antworten. Die eigene Angabe zählt als schwache Vorinformation (±250),
 * damit ein einzelner Ausrutscher nicht alles entscheidet.
 */
export function estimateRating(start: number, answers: PlacementAnswer[]): { rating: number; rd: number } {
  let sum = 0, mean = 0
  const pts: [number, number][] = []
  for (let r = 200; r <= 2400; r += 10) {
    let lp = -(((r - start) / 250) ** 2) / 2
    for (const a of answers) {
      const e = expected(r, a.rating)
      lp += Math.log(a.correct ? e : 1 - e)
    }
    pts.push([r, lp])
  }
  const max = Math.max(...pts.map((p) => p[1]))
  for (const [r, lp] of pts) {
    const w = Math.exp(lp - max)
    sum += w
    mean += w * r
  }
  mean /= sum
  const v = pts.reduce((s, [r, lp]) => s + Math.exp(lp - max) * (r - mean) ** 2, 0) / sum
  return { rating: Math.round(mean), rd: Math.max(80, Math.min(250, Math.round(Math.sqrt(v)))) }
}
