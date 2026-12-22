/** Besondere Züge: Brillant, Stark, Chance verpasst. Alles aus nachprüfbaren Bedingungen. */
import { Chess, PIECE, uciOf, type Move } from './chess'
import type { PlyEval } from './db'
import { forColor, scoreOf, winPercent } from './eval'
import { captureGain, winningCaptures } from './facts'

export interface Special {
  move: Move
  prev: Move | null
  /** Bewertung vor dem Zug (mit Alternativen) */
  before: PlyEval
  after: PlyEval
  loss: number
  /** verlorene Gewinnchance des Zugs davor */
  prevLoss: number
}

/** Bietet der Zug eine Figur (keinen Bauern) an, die der Gegner wirklich nehmen kann? */
function sacrifices(m: Move): boolean {
  const got = m.captured ? PIECE[m.captured].value : 0
  const caps = winningCaptures(m.after).filter((w) => w.move.captured !== 'p')
  return caps.some((w) => w.gain - got >= 2)
}

export function specialClass(x: Special): 'brilliant' | 'great' | 'miss' | null {
  const c = x.move.color
  const before = winPercent(forColor(scoreOf(x.before), c))
  const after = winPercent(forColor(scoreOf(x.after), c))
  const choices = new Chess(x.move.before).moves().length
  const isBest = x.before.best === uciOf(x.move)
  // Beste Alternative zum gespielten Zug
  const alts = [
    ...(isBest || !x.before.best ? [] : [before]),
    ...x.before.alts.filter((a) => a.move !== uciOf(x.move)).map((a) => winPercent(forColor(a, c))),
  ]
  // Frühere Auswertungen enthalten manchmal denselben Zug doppelt; dann ist der Vergleich nicht verlässlich.
  const moves = x.before.alts.map((a) => a.move)
  const sure = new Set([x.before.best, ...moves]).size === moves.length + 1
  const second = alts.length && sure ? Math.max(...alts) : null

  // Kein Kunststück, wenn man auch ohne Opfer schon klar gewinnt oder ein einfacher Zug fast genauso gut ist.
  if (choices > 1 && isBest && second !== null && second < 90 && before - second >= 5 && after >= 50 && !x.move.san.endsWith('#') && sacrifices(x.move)) return 'brilliant'
  if (choices > 1 && isBest && second !== null && after >= 40 && before - second >= 10) {
    const recapture = !!x.prev?.captured && !!x.move.captured && x.prev.to === x.move.to
    const easyWin = !!x.move.captured && captureGain(x.move) >= 1
    if (!recapture && !easyWin && !x.move.san.endsWith('#')) return 'great'
  }
  if (x.loss >= 10 && x.prevLoss >= 10 && after >= 45) return 'miss'
  return null
}
