import { Chess, opposite, SQUARES_ALL, turnOf, type Color, type Square } from './chess'

const file = (s: Square) => s.charCodeAt(0) - 97
const rank = (s: Square) => Number(s[1])

export interface PawnRace {
  /** Alle Felder des Quadrats */
  squares: Square[]
  /** Farbe des Bauern */
  pawn: Color
  /** drin = steht im Quadrat, knapp = kommt mit diesem Zug hinein, draussen = zu spät */
  king: 'drin' | 'knapp' | 'draussen'
}

/** Quadratregel: Holt der König den einzigen Bauern ein? null, wenn mehr als ein Bauer oder andere Figuren auf dem Brett sind. */
export function pawnRace(fen: string): PawnRace | null {
  const c = new Chess(fen, { skipValidation: true })
  const men = SQUARES_ALL.flatMap((s) => { const p = c.get(s); return p ? [{ s, ...p }] : [] })
  const pawn = men.find((m) => m.type === 'p')
  if (men.length !== 3 || !pawn) return null
  const king = men.find((m) => m.type === 'k' && m.color === opposite(pawn.color))!.s
  const end = pawn.color === 'w' ? 8 : 1
  const row = rank(pawn.s) === (pawn.color === 'w' ? 2 : 7) ? (pawn.color === 'w' ? 3 : 6) : rank(pawn.s) // Doppelschritt
  const size = Math.abs(end - row)
  const side = Math.sign(file(king) - file(pawn.s)) || 1
  const squares = SQUARES_ALL.filter((s) => {
    const across = (file(s) - file(pawn.s)) * side
    return across >= 0 && across <= size && Math.abs(end - rank(s)) <= size
  })
  const far = Math.max(Math.abs(file(king) - file(pawn.s)), Math.abs(end - rank(king)))
  return { squares, pawn: pawn.color, king: far <= size ? 'drin' : far === size + 1 && turnOf(fen) !== pawn.color ? 'knapp' : 'draussen' }
}

/** Ein Satz dazu, solange `me` am Zug ist */
export function raceText(r: PawnRace, me: Color): string {
  if (r.pawn === me) return r.king === 'draussen' ? 'Der gegnerische König steht außerhalb der grünen Felder. Lauf mit dem Bauern.' : 'Der gegnerische König steht in den grünen Feldern. Er holt deinen Bauern allein ein.'
  if (r.king === 'drin') return 'Dein König steht in den grünen Feldern. Zieh schräg auf den Bauern zu, dann bleibst du drin.'
  if (r.king === 'knapp') return 'Dein König steht knapp außerhalb der grünen Felder. Geh jetzt hinein.'
  return 'Dein König steht zu weit weg, der Bauer läuft durch. Nimm den letzten Zug mit „Rückgängig“ zurück.'
}
