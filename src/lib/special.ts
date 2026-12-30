/** Besondere Züge: Brillant, Stark, Chance verpasst. Alles aus nachprüfbaren Bedingungen. */
import { Chess, PIECE, uciOf, type Move } from './chess'
import type { PlyEval } from './db'
import { forColor, scoreOf, winPercent } from './eval'
import { captureGain, hangingSquares, winningCaptures } from './facts'

export interface Special {
  move: Move
  prev: Move | null
  /** Bewertung vor dem Zug (mit Alternativen) */
  before: PlyEval
  after: PlyEval
  loss: number
  /** verlorene Gewinnchance des Zugs davor */
  prevLoss: number
  /** dasselbe nach der Spielstärke (`niveau.ts`), sonst gelten `loss` und `prevLoss` */
  own?: { loss: number; prevLoss: number }
}

/** Bietet der Zug eine Figur (keinen Bauern) an, die der Gegner wirklich nehmen kann? `neu` = sie stand vorher noch nicht in Gefahr. */
function sacrifices(m: Move): 'neu' | 'alt' | null {
  const got = m.captured ? PIECE[m.captured].value : 0
  const caps = winningCaptures(m.after).filter((w) => w.move.captured !== 'p' && w.gain - got >= 2)
  if (!caps.length) return null
  const old = hangingSquares(m.before, m.color) ?? []
  return caps.some((w) => !old.includes(w.move.to === m.to ? m.from : w.move.to)) ? 'neu' : 'alt'
}

export function specialClass(x: Special): 'brilliant' | 'great' | 'miss' | null {
  const c = x.move.color
  const before = winPercent(forColor(scoreOf(x.before), c))
  const after = winPercent(forColor(scoreOf(x.after), c))
  // Nur nachzählen, wenn es darauf ankommt
  const choice = () => new Chess(x.move.before).moves().length > 1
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

  // Ein richtiges Opfer muss nicht der einzige Weg sein. Kein Kunststück ist es, wenn man auch ohne Opfer schon klar gewinnt,
  // oder wenn die Figur ohnehin verloren war und ein anderer Zug fast genauso gut ist.
  if (x.loss < 2 && second !== null && second < 90 && after >= 50 && !x.move.san.endsWith('#') && choice()) {
    const offer = sacrifices(x.move)
    if (offer === 'neu' || (offer && isBest && before - second >= 5)) return 'brilliant'
  }
  if (isBest && second !== null && second < 75 && after >= 40 && before - second >= 10 && choice()) {
    const recapture = !!x.prev?.captured && !!x.move.captured && x.prev.to === x.move.to
    const easyWin = !!x.move.captured && captureGain(x.move) >= 1
    if (!recapture && !easyWin && !x.move.san.endsWith('#')) return 'great'
  }
  const own = x.own ?? x
  if (own.loss >= 10 && own.prevLoss >= 10 && after >= 45) return 'miss'
  return null
}
