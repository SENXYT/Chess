/**
 * Bewerten nach Spielstärke. Die Zahlen stammen aus 12 649 gewerteten Lichess-Partien mit Engine-Bewertung (November 2026, ab 3 Minuten):
 * Wie oft gewinnt man auf welchem Niveau mit welchem Vorteil, und wie genau spielt man dort?
 */
import { db, type GameRow } from './db'
import { mean, STANDARD_SLOPE, type Score } from './eval'
import { getSettings } from './settings'

const between = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x))

/** Wie stark ein Vorteil in Partien auf diesem Niveau zählt. Gemessen von 800 (0,0012) bis 2400 (0,0035). */
export const measuredSlope = (level: number) => 0.00145 + (between(level, 800, 2400) - 1000) * 1.46e-6

/**
 * Gewinnchance 0–100, nach der die Zugart bestimmt wird. Sie liegt auf halbem Weg zwischen dem, was auf dem eigenen Niveau wirklich zählt,
 * und der üblichen Kurve: Kleinigkeiten gelten bei Anfängern nicht mehr als Fehler, eine verschenkte Figur bleibt einer.
 */
export function levelWin(s: Score, level: number): number {
  const cp = s.mate !== null ? (s.mate > 0 ? 1200 : -1200) : between(s.cp ?? 0, -1000, 1000)
  return 100 / (1 + Math.exp((-(measuredSlope(level) + STANDARD_SLOPE) / 2) * cp))
}

const MIN_MOVES = 10
/**
 * Auf welchem Niveau wurde in dieser Partie gespielt? Ausgangspunkt ist die Wertung. Dann zählt, wie genau die Züge im Vergleich zu echten Partien
 * auf diesem Niveau waren. Eine übliche Abweichung entspricht dabei 200 Punkten, wie im Elo-System angenommen. null = zu wenige Züge.
 * `losses` = verlorene Gewinnchance je eigenem Zug in Prozentpunkten (übliche Kurve).
 */
export function gameElo(losses: number[], level: number): number | null {
  const n = losses.length
  if (n < MIN_MOVES) return null
  const x = (between(level, 600, 2400) - 1200) / 400
  const usual = 2.4531 - 0.2326 * x + 0.0045 * x * x + (0.2138 * 30) / n
  const spread = Math.sqrt(0.4143 + (0.3025 * 30) / n)
  const got = mean(losses.map((l) => between(l, 0, 30))) ** 0.7
  return Math.max(100, Math.round((level + 200 * between((usual - got) / spread, -2.5, 2.5)) / 50) * 50)
}

/** Meine Wertung für diese Partie: aus der Partie selbst, sonst aus der letzten Partie mit Wertung, sonst die Angabe vom Start. */
export async function ownLevel(g?: Pick<GameRow, 'myColor' | 'whiteElo' | 'blackElo'>): Promise<number> {
  const of = (x: Pick<GameRow, 'myColor' | 'whiteElo' | 'blackElo'>) => (x.myColor === 'w' ? x.whiteElo : x.blackElo)
  const own = g && of(g)
  if (own) return own
  const last = await db.games.orderBy('at').reverse().filter((x) => !!of(x)).first()
  return (last && of(last)) ?? (await getSettings()).startRating
}
