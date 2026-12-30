import type { Color } from './chess'
import type { MoveClass, PlyEval } from './db'

export interface Score { cp: number | null; mate: number | null }

export const STANDARD_SLOPE = 0.00368208
/** Gewinnwahrscheinlichkeit 0–100 aus Sicht der bewerteten Seite (Formel von Lichess). */
export function winPercent(s: Score): number {
  if (s.mate !== null) return s.mate > 0 ? 100 : 0
  const cp = Math.max(-1000, Math.min(1000, s.cp ?? 0))
  return 50 + 50 * (2 / (1 + Math.exp(-STANDARD_SLOPE * cp)) - 1)
}

export const negate = (s: Score): Score => ({
  cp: s.cp === null ? null : s.cp === 0 ? 0 : -s.cp,
  mate: s.mate === null ? null : -s.mate,
})
export const forColor = (whiteView: Score, c: Color): Score => (c === 'w' ? whiteView : negate(whiteView))

type Plain = 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'

/** Ein Matt in einem oder zwei Zügen übersehen: Es ist weg oder dauert jetzt deutlich länger. */
export const missedShortMate = (before: Score, after: Score): boolean =>
  before.mate !== null && before.mate > 0 && before.mate <= 2 && !(after.mate !== null && after.mate > 0 && after.mate <= before.mate + 1)

/** Läuft in ein Matt im nächsten Zug, obwohl vorher keines oder nur ein deutlich längeres da war. */
export const walksIntoMate = (before: Score, after: Score): boolean =>
  after.mate === -1 && !(before.mate !== null && before.mate < 0 && before.mate >= -2)

/**
 * Ist die Partie schon entschieden, ändert kaum ein Zug noch die Gewinnchance. Dann zählt, wie viel schneller oder klarer es gegangen wäre.
 * Bewertungen aus Sicht des Spielers, der gezogen hat, nicht für den Zug von Stockfish selbst.
 */
function decidedClass(before: Score, after: Score): 'best' | 'excellent' | 'good' | 'inaccuracy' {
  if (missedShortMate(before, after) || walksIntoMate(before, after)) return 'inaccuracy'
  const slower = (moves: number) => (moves <= 0 ? 'best' : moves <= 2 ? 'excellent' : 'good')
  if (before.mate !== null && before.mate > 0) {
    if (after.mate !== null && after.mate > 0) return slower(after.mate - (before.mate - 1))
    return 'good'
  }
  if (before.mate !== null) return after.mate !== null && after.mate < 0 ? slower(after.mate - before.mate) : 'excellent'
  if (after.mate !== null) return after.mate > 0 ? 'excellent' : 'good'
  const drop = (before.cp ?? 0) - (after.cp ?? 0)
  return drop >= 300 && drop >= Math.abs(before.cp ?? 0) / 4 ? 'good' : 'excellent'
}

/**
 * Einstufung nach verlorener Gewinnchance in Prozentpunkten (Grenzen wie bei Chess.com). `givesAway` = eine Figur ist weg.
 * `isBest` = kein Zug war besser. Brillant, Stark und Verpasst: `special.ts`.
 */
export function classify(loss: number, isBest: boolean, givesAway = false, before?: Score, after?: Score): Plain {
  if (isBest) return 'best'
  if (givesAway) return loss < 10 ? 'mistake' : 'blunder'
  if (loss < 5) {
    const fine = before && after ? decidedClass(before, after) : 'excellent'
    return fine === 'excellent' && loss >= 2 ? 'good' : fine
  }
  if (loss < 10) return 'inaccuracy'
  if (loss < 20) return 'mistake'
  return 'blunder'
}

/** Reihenfolge = Anzeige von oben nach unten */
export const CLASS_INFO: Record<MoveClass, { name: string; mark: string; tone: 'top' | 'good' | 'warn' | 'bad' | 'muted'; what: string }> = {
  brilliant: { name: 'Brillant', mark: '!!', tone: 'top', what: 'Opfert eine Figur, und das ist trotzdem richtig.' },
  great: { name: 'Stark', mark: '!', tone: 'top', what: 'Der einzige gute Zug.' },
  best: { name: 'Bester Zug', mark: '★', tone: 'good', what: 'Kein anderer Zug war besser.' },
  excellent: { name: 'Sehr gut', mark: '✓✓', tone: 'good', what: 'Fast so gut wie der beste Zug.' },
  good: { name: 'Gut', mark: '✓', tone: 'good', what: 'Ordentlich, es gab nur etwas Besseres.' },
  book: { name: 'Theorie', mark: '▤', tone: 'muted', what: 'Ein bekannter Eröffnungszug.' },
  inaccuracy: { name: 'Ungenau', mark: '?!', tone: 'warn', what: 'Kostet ein wenig.' },
  mistake: { name: 'Fehler', mark: '?', tone: 'bad', what: 'Verschlechtert deine Lage spürbar.' },
  miss: { name: 'Chance verpasst', mark: '✕', tone: 'bad', what: 'Der andere hatte gerade einen Fehler gemacht, und er wurde nicht genutzt.' },
  blunder: { name: 'Patzer', mark: '??', tone: 'bad', what: 'Ein schwerer Fehler, der oft die Partie kostet.' },
}
export const CLASS_ORDER = Object.keys(CLASS_INFO) as MoveClass[]
/** Diese Züge werden erklärt und später geübt. */
export const isErrorClass = (c: MoveClass | null | undefined) => c === 'mistake' || c === 'blunder' || c === 'miss'

/** Genauigkeit eines einzelnen Zuges in Prozent (Formel von Lichess). */
export function moveAccuracy(loss: number): number {
  if (loss <= 0) return 100
  // +1: kleiner Ausgleich, weil auch die Engine nicht unendlich genau rechnet
  return Math.max(0, Math.min(100, 103.1668100711649 * Math.exp(-0.04354415386753951 * loss) - 3.166924740191411 + 1))
}

/** Wie stark ein Zug die Verluste einer Partie verdünnt: In einer entschiedenen Stellung (zehn Bauern Vorsprung oder Matt) nur halb, sonst hebt ein langer Schluss die Genauigkeit zu stark. `e` = Bewertung vor dem Zug. */
export const moveWeight = (e: Score): number => (e.mate !== null || Math.abs(e.cp ?? 0) >= 1000 ? 0.5 : 1)

/**
 * Genauigkeit einer Partie, angelehnt an Chess.com. Deren Formel ist geheim, die Kurve ist an echte Werte von dort angepasst
 * (`tests/chesscom-genauigkeit.json`). `losses` = verlorene Gewinnchance je Zug in Prozentpunkten, `weights` siehe `moveWeight`.
 */
export function accuracyOf(losses: number[], weights: number[] = losses.map(() => 1)): number {
  const lost = losses.reduce((a, l) => a + Math.max(0, Math.min(20, l)), 0)
  const d = lost / Math.max(1, weights.reduce((a, w) => a + w, 0))
  return 100 * Math.exp(-0.059 * d ** 1.3)
}

/**
 * Genauigkeit nach dem veröffentlichten Lichess-Verfahren (trifft die Werte dort auf etwa 0,3 Punkte): Züge in spannenden Phasen zählen stärker
 * als in ruhigen, und einzelne Patzer ziehen den Wert deutlich herunter (harmonisches Mittel).
 * `wins` = Gewinnchance von Weiß vor dem ersten und nach jedem Zug. `first` = wer den ersten Zug macht.
 */
export function lichessAccuracy(raw: number[], first: Color): { w: number | null; b: number | null } {
  const wins = raw.map((w) => Math.max(2.46, Math.min(97.54, w))) // Lichess rechnet Matt wie zehn Bauern Vorsprung
  const n = wins.length - 1
  if (n < 2) return { w: null, b: null }
  const size = Math.max(2, Math.min(8, Math.floor(n / 10)))
  const out = { w: [] as [number, number][], b: [] as [number, number][] }
  for (let i = 0; i < n; i++) {
    // Die ersten Züge teilen sich das erste Fenster, danach wandert es mit.
    const from = Math.max(0, i - size + 2)
    const weight = Math.max(0.5, Math.min(12, spread(wins.slice(from, from + size))))
    const c: Color = (i % 2 === 0) === (first === 'w') ? 'w' : 'b'
    const loss = c === 'w' ? wins[i]! - wins[i + 1]! : wins[i + 1]! - wins[i]!
    out[c].push([moveAccuracy(loss), weight])
  }
  const total = (xs: [number, number][]) => {
    if (!xs.length) return null
    const weighted = xs.reduce((a, [acc, w]) => a + acc * w, 0) / xs.reduce((a, [, w]) => a + w, 0)
    const harmonic = xs.length / xs.reduce((a, [acc]) => a + 1 / Math.max(1, acc), 0)
    return (weighted + harmonic) / 2
  }
  return { w: total(out.w), b: total(out.b) }
}
const spread = (xs: number[]) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0)
export function stdDev(xs: number[]): number {
  if (xs.length < 2) return 0
  const m = mean(xs)
  return Math.sqrt(xs.reduce((a, x) => a + (x - m) ** 2, 0) / (xs.length - 1))
}

export function formatScore(s: Score): string {
  if (s.mate !== null) return s.mate === 0 ? 'Matt' : `${s.mate > 0 ? '' : '−'}Matt in ${Math.abs(s.mate)}`
  const v = (s.cp ?? 0) / 100
  return `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(1).replace('.', ',')}`
}

/** Satz statt Zahl; Score aus Sicht von Weiß. */
export function describeScore(s: Score): string {
  if (s.mate !== null) return `${s.mate > 0 ? 'Weiß' : 'Schwarz'} kann Matt erzwingen`
  const w = winPercent(s)
  const side = w >= 50 ? 'Weiß' : 'Schwarz'
  const d = Math.abs(w - 50)
  if (d < 5) return 'Ungefähr ausgeglichen'
  if (d < 15) return `${side} steht etwas besser`
  if (d < 30) return `${side} steht klar besser`
  return `${side} steht auf Gewinn`
}

export const scoreOf = (e: Pick<PlyEval, 'cp' | 'mate'>): Score => ({ cp: e.cp, mate: e.mate })
