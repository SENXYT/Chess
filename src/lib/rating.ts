import { db, type RatingPoint, type TrainerDb } from './db'

export interface Rating { rating: number; rd: number }
const Q = Math.LN10 / 400
const g = (rd: number) => 1 / Math.sqrt(1 + (3 * Q * Q * rd * rd) / Math.PI ** 2)

export function expected(me: number, puzzle: number, rd = 0): number {
  return 1 / (1 + 10 ** ((-g(rd) * (me - puzzle)) / 400))
}

/** Glicko-1 für eine einzelne Aufgabe. RD bleibt zwischen 55 und 300, damit die Wertung beweglich bleibt. */
export function updateRating(me: Rating, puzzle: number, score: number, puzzleRd = 75): Rating {
  const gr = g(puzzleRd)
  const e = expected(me.rating, puzzle, puzzleRd)
  const d2 = 1 / (Q * Q * gr * gr * e * (1 - e))
  const inv = 1 / (me.rd * me.rd) + 1 / d2
  const rating = me.rating + (Q / inv) * gr * (score - e)
  return { rating: Math.max(100, Math.min(3000, rating)), rd: Math.max(55, Math.min(300, Math.sqrt(1 / inv))) }
}

/** Ohne Hilfe 1, nur das Motiv verraten 0,5, sonst 0. */
export const scoreFor = (correct: boolean, hints: number) => (!correct ? 0 : hints === 0 ? 1 : hints === 1 ? 0.5 : 0)

export async function currentRating(fallback = 500, d: TrainerDb = db): Promise<Rating> {
  const last: RatingPoint | undefined = await d.ratings.orderBy('id').last()
  return last ? { rating: last.rating, rd: last.rd } : { rating: fallback, rd: 200 }
}
