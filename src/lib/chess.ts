import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js'

export type { Color, Move, PieceSymbol, Square }
export { Chess }

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'

/** Schlüssel einer Stellung ohne Zugzähler: gleiche Stellung über andere Zugfolge = gleicher Schlüssel. */
export function posKey(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

/** Artikel + Name für Sätze: akk = „den Turm“, nom = „der Turm“ */
export const PIECE: Record<PieceSymbol, { name: string; nom: string; akk: string; dein: string; deinen: string; value: number }> = {
  p: { name: 'Bauer', nom: 'der Bauer', akk: 'den Bauern', dein: 'dein Bauer', deinen: 'deinen Bauern', value: 1 },
  n: { name: 'Springer', nom: 'der Springer', akk: 'den Springer', dein: 'dein Springer', deinen: 'deinen Springer', value: 3 },
  b: { name: 'Läufer', nom: 'der Läufer', akk: 'den Läufer', dein: 'dein Läufer', deinen: 'deinen Läufer', value: 3 },
  r: { name: 'Turm', nom: 'der Turm', akk: 'den Turm', dein: 'dein Turm', deinen: 'deinen Turm', value: 5 },
  q: { name: 'Dame', nom: 'die Dame', akk: 'die Dame', dein: 'deine Dame', deinen: 'deine Dame', value: 9 },
  k: { name: 'König', nom: 'der König', akk: 'den König', dein: 'dein König', deinen: 'deinen König', value: 100 },
}

export const opposite = (c: Color): Color => (c === 'w' ? 'b' : 'w')
export const longColor = (c: Color) => (c === 'w' ? ('white' as const) : ('black' as const))
export const colorName = (c: Color) => (c === 'w' ? 'Weiß' : 'Schwarz')
export const turnOf = (fen: string): Color => (fen.split(' ')[1] === 'b' ? 'b' : 'w')

export function legalDests(fen: string): Map<Square, Square[]> {
  const map = new Map<Square, Square[]>()
  for (const m of new Chess(fen).moves({ verbose: true })) {
    const list = map.get(m.from) ?? []
    if (!list.includes(m.to)) list.push(m.to)
    map.set(m.from, list)
  }
  return map
}

/**
 * Rochade durch weites Ziehen: Der König wird auf seiner Reihe mindestens zwei Felder zur Seite gezogen, gern bis zum Turm oder über den Rand hinaus.
 * `files` und `ranks` = Weg in Feldern aus Sicht von Weiß. Gibt das Feld zurück, auf dem der König bei der Rochade landet.
 */
export function castleTarget(fen: string, from: Square, files: number, ranks: number): Square | null {
  if (Math.abs(files) < 1.5 || Math.abs(ranks) > 1) return null
  const m = new Chess(fen).moves({ verbose: true, square: from }).find((x) => (files > 0 ? x.isKingsideCastle() : x.isQueensideCastle()))
  return m ? m.to : null
}

export function uciOf(m: Pick<Move, 'from' | 'to' | 'promotion'>): string {
  return m.from + m.to + (m.promotion ?? '')
}

/** Gemerkte Züge: Eine Auswertung spielt dieselben Fortsetzungen viele Male nach. */
const played = new Map<string, Move | null>()
/** Spielt einen Zug (UCI oder SAN). Gibt null zurück, wenn er nicht erlaubt ist. */
export function tryMove(fen: string, move: string): Move | null {
  const key = `${fen}|${move}`
  let m = played.get(key)
  if (m === undefined) {
    if (played.size >= 3000) played.clear()
    m = findMove(fen, move)
    played.set(key, m)
  }
  return m
}
function findMove(fen: string, move: string): Move | null {
  const c = new Chess(fen)
  try {
    const u = /^([a-h][1-8])([a-h][1-8])([qrbn])?$/.exec(move)
    if (u) return c.move({ from: u[1]!, to: u[2]!, promotion: u[3] })
    return c.move(move)
  } catch {
    return null
  }
}

export function playMoves(fen: string, moves: string[]): Move[] {
  const out: Move[] = []
  let f = fen
  for (const mv of moves) {
    const m = tryMove(f, mv)
    if (!m) break
    out.push(m)
    f = m.after
  }
  return out
}

/** Materialsumme aus Sicht von `color` in Bauerneinheiten. */
export function material(fen: string, color: Color): number {
  let sum = 0
  for (const ch of fen.split(' ')[0]!) {
    const t = ch.toLowerCase() as PieceSymbol
    if (!(t in PIECE) || t === 'k') continue
    const own = (ch === ch.toUpperCase()) === (color === 'w')
    sum += own ? PIECE[t].value : -PIECE[t].value
  }
  return sum
}

export function endState(c: Chess): { over: boolean; result: '1-0' | '0-1' | '1/2-1/2' | '*'; reason: string } {
  if (c.isCheckmate()) return { over: true, result: c.turn() === 'w' ? '0-1' : '1-0', reason: 'Schachmatt' }
  if (c.isStalemate()) return { over: true, result: '1/2-1/2', reason: 'Patt' }
  if (c.isInsufficientMaterial()) return { over: true, result: '1/2-1/2', reason: 'Zu wenig Material zum Mattsetzen' }
  if (c.isThreefoldRepetition()) return { over: true, result: '1/2-1/2', reason: 'Dreimal dieselbe Stellung' }
  if (c.isDrawByFiftyMoves()) return { over: true, result: '1/2-1/2', reason: '50 Züge ohne Schlagen und Bauernzug' }
  return { over: false, result: '*', reason: '' }
}

export const SQUARES_ALL: Square[] = [...'87654321'].flatMap((r) => [...'abcdefgh'].map((f) => (f + r) as Square))

/** Regelkonforme Stellung? Stockfish beendet sich bei unmöglichen Stellungen (z. B. Gegner im Schach, obwohl ich am Zug bin). */
export function legalPosition(fen: string): boolean {
  try {
    const c = new Chess(fen)
    const king = c.findPiece({ type: 'k', color: opposite(c.turn()) })[0]!
    if (c.isAttacked(king, c.turn())) return false
    return !/[pP]/.test(fen.split(' ')[0]!.split('/')[0]! + fen.split(' ')[0]!.split('/')[7]!)
  } catch {
    return false
  }
}
