/**
 * Prüfbare Fakten über eine Stellung. Alles hier wird ausgerechnet, nichts geraten –
 * Erklärungen in der App dürfen sich nur auf diese Funktionen und die Engine stützen.
 */
import { Chess, opposite, PIECE, SQUARES_ALL, turnOf, type Color, type Move, type PieceSymbol, type Square } from './chess'

const val = (t: PieceSymbol) => PIECE[t].value

/** Dieselbe Stellung, aber `color` ist am Zug. null, wenn das regelwidrig wäre (die andere Seite steht im Schach). */
export function withTurn(fen: string, color: Color): string | null {
  if (turnOf(fen) === color) return fen
  const c = new Chess(fen, { skipValidation: true })
  if (c.isCheck()) return null
  const p = fen.split(' ')
  p[1] = color
  p[3] = '-'
  return p.join(' ')
}

/** Reihenfolge, in der chess.js die Felder durchgeht: von a8 bis h1 */
const order = (sq: Square) => (8 - Number(sq[1])) * 8 + sq.charCodeAt(0) - 97
/** Alle erlaubten Züge dieser Figuren. Alle Züge einer Stellung aufzuzählen dauert viel länger. */
const movesFrom = (c: Chess, from: Iterable<Square>): Move[] => [...from].sort((a, b) => order(a) - order(b)).flatMap((square) => c.moves({ verbose: true, square }))

/** Bester Materialgewinn durch Schlagabtausch auf einem Feld (Seite am Zug schlägt zuerst, darf jederzeit aufhören). */
function exchange(fen: string, sq: Square): number {
  const c = new Chess(fen)
  // Die billigste Figur schlägt zuerst
  const from = c.attackers(sq, c.turn()).sort((a, b) => val(c.get(a)!.type) - val(c.get(b)!.type) || order(a) - order(b))
  for (const square of from) {
    const m = c.moves({ verbose: true, square }).find((x) => x.to === sq && x.captured)
    if (m) return Math.max(0, captureGain(m))
  }
  return 0
}

/** Was bringt dieser Schlagzug, wenn beide auf dem Feld vernünftig weiterschlagen? */
export function captureGain(m: Move): number {
  const promo = m.promotion ? val(m.promotion) - 1 : 0
  return (m.captured ? val(m.captured) : 0) + promo - exchange(m.after, m.to)
}

export interface Win { move: Move; gain: number }

/** Schlagzüge, die sofort Material gewinnen; bester zuerst. */
export function winningCaptures(fen: string): Win[] {
  const c = new Chess(fen)
  const me = c.turn(), from = new Set<Square>()
  for (const sq of SQUARES_ALL) if (c.get(sq)?.color === opposite(me)) for (const x of c.attackers(sq, me)) from.add(x)
  if (fen.split(' ')[3] !== '-') for (const sq of c.findPiece({ type: 'p', color: me })) from.add(sq)
  return movesFrom(c, from)
    .filter((m) => m.captured && (!m.promotion || m.promotion === 'q'))
    .map((move) => ({ move, gain: captureGain(move) }))
    .filter((x) => x.gain > 0)
    .sort((a, b) => b.gain - a.gain)
}

/** Felder mit Figuren von `color`, die der Gegner mit Gewinn schlagen könnte. null = nicht bestimmbar (Schach). */
export function hangingSquares(fen: string, color: Color): Square[] | null {
  const f = withTurn(fen, opposite(color))
  if (!f) return null
  return [...new Set(winningCaptures(f).map((w) => (w.move.isEnPassant() ? ((w.move.to[0]! + w.move.from[1]!) as Square) : w.move.to)))]
}

export type Reach = 'schlagen' | 'angreifen' | 'eingebaut'
/**
 * Alles von `color` (auch Bauern, ohne König), was niemand deckt, und wie gut die Seite am Zug herankommt:
 * sofort schlagen, mit dem nächsten Zug angreifen oder gerade gar nicht (z. B. der Turm in der Ecke hinter seinem Bauern).
 */
export function loosePieces(fen: string, color: Color): { square: Square; reach: Reach }[] {
  const c = new Chess(fen, { skipValidation: true })
  const me = opposite(color)
  const loose = SQUARES_ALL.filter((sq) => {
    const p = c.get(sq)
    return p && p.color === color && p.type !== 'k' && c.attackers(sq, color).length === 0
  })
  if (!loose.length) return []
  const moves = new Chess(fen).moves({ verbose: true })
  const after = moves.map((m) => new Chess(m.after))
  return loose.map((square) => ({
    square,
    reach: moves.some((m) => m.to === square) ? 'schlagen' : after.some((a) => a.get(square)?.color === color && a.attackers(square, me).length > 0) ? 'angreifen' : 'eingebaut',
  }))
}

export function mateInOne(fen: string): Move | null {
  const c = new Chess(fen)
  const san = c.moves().find((m) => m.endsWith('#'))
  return san ? c.move(san) : null
}

export const isCheckMove = (m: Move) => m.san.endsWith('+') || m.san.endsWith('#')

function attackedBy(c: Chess, from: Square, color: Color): Square[] {
  return SQUARES_ALL.filter((sq) => {
    const p = c.get(sq)
    return p && p.color !== color && c.attackers(sq, color).includes(from)
  })
}

/** Greift die gerade gezogene Figur zwei lohnende Ziele zugleich an? Gibt die Zielfelder zurück. */
export function forkTargets(m: Move): Square[] {
  const c = new Chess(m.after)
  const moved = m.promotion ?? m.piece
  // Kann der Gegner die gabelnde Figur einfach gewinnen, ist es keine Gabel.
  if (exchange(m.after, m.to) > 0) return []
  const targets = attackedBy(c, m.to, m.color).filter((sq) => {
    const p = c.get(sq)!
    if (p.type === 'k') return true
    if (p.type === 'p') return false
    return val(p.type) > val(moved) || c.attackers(sq, p.color).length === 0
  })
  return targets.length >= 2 ? targets : []
}

const DIRS: Record<'b' | 'r', [number, number][]> = {
  b: [[1, 1], [1, -1], [-1, 1], [-1, -1]],
  r: [[1, 0], [-1, 0], [0, 1], [0, -1]],
}
const sqAt = (f: number, r: number): Square | null => (f < 0 || f > 7 || r < 0 || r > 7 ? null : (String.fromCharCode(97 + f) + (r + 1) as Square))

export interface LineTactic { kind: 'pin' | 'skewer'; by: Square; front: Square; back: Square }

/** Fesselungen und Spieße, die `color` gerade mit Läufer, Turm oder Dame ausübt. */
export function lineTactics(fen: string, color: Color): LineTactic[] {
  const c = new Chess(fen, { skipValidation: true })
  const out: LineTactic[] = []
  for (const by of SQUARES_ALL) {
    const p = c.get(by)
    if (!p || p.color !== color || !'brq'.includes(p.type)) continue
    const dirs = p.type === 'q' ? [...DIRS.b, ...DIRS.r] : DIRS[p.type as 'b' | 'r']
    for (const [df, dr] of dirs) {
      let f = by.charCodeAt(0) - 97 + df
      let r = Number(by[1]) - 1 + dr
      const hit: Square[] = []
      for (let sq = sqAt(f, r); sq && hit.length < 2; f += df, r += dr, sq = sqAt(f, r)) {
        const q = c.get(sq)
        if (!q) continue
        if (q.color === color) break
        hit.push(sq)
      }
      if (hit.length < 2) continue
      const [front, back] = hit as [Square, Square]
      const a = c.get(front)!.type
      const b = c.get(back)!.type
      if (a === 'p' || b === 'p') continue
      if (a === 'k' || (val(a) > val(b) && val(a) > val(p.type))) out.push({ kind: 'skewer', by, front, back })
      else if (b === 'k' || (val(b) > val(a) && val(b) > val(p.type))) out.push({ kind: 'pin', by, front, back })
    }
  }
  return out
}

/** Hat der Zug den Weg für eine andere eigene Figur geöffnet, die jetzt Schach gibt oder etwas Wertvolles angreift? */
export function discoveredTarget(m: Move): { by: Square; target: Square } | null {
  const before = new Chess(m.before)
  const after = new Chess(m.after)
  for (const sq of SQUARES_ALL) {
    const p = after.get(sq)
    if (!p || p.color === m.color || p.type === 'p') continue
    const old = before.attackers(sq, m.color)
    for (const by of after.attackers(sq, m.color)) {
      if (by === m.to || old.includes(by)) continue
      const a = after.get(by)!
      if (p.type === 'k' || val(p.type) > val(a.type) || after.attackers(sq, p.color).length === 0) return { by, target: sq }
    }
  }
  return null
}

/** Grundreihenmatt: König auf der eigenen Grundreihe, Turm oder Dame setzt auf dieser Reihe matt. */
export function isBackRankMate(m: Move): boolean {
  if (!m.san.endsWith('#')) return false
  const c = new Chess(m.after)
  const king = c.findPiece({ type: 'k', color: opposite(m.color) })[0]!
  const rank = m.color === 'w' ? '8' : '1'
  const piece = m.promotion ?? m.piece
  return king[1] === rank && m.to[1] === rank && (piece === 'r' || piece === 'q')
}

/** Bauern des Gegners, die im nächsten Zug zur Dame werden, ohne dass man sie gleich schlagen kann */
export function promotionThreats(fen: string, me: Color): Move[] {
  const f = withTurn(fen, opposite(me))
  if (!f) return []
  const row = me === 'w' ? '2' : '7'
  return SQUARES_ALL.filter((s) => s[1] === row).flatMap((s) => movesFrom(new Chess(f), [s])).filter((m) => m.piece === 'p' && m.promotion === 'q' && !m.captured && exchange(m.after, m.to) === 0)
}
/** Figuren des Gegners, die gerade Schach geben */
export function checkers(fen: string, me: Color): { from: Square; to: Square }[] {
  const c = new Chess(fen, { skipValidation: true })
  const king = c.findPiece({ type: 'k', color: me })[0]
  return king ? c.attackers(king, opposite(me)).map((from) => ({ from, to: king })) : []
}

/** Was droht der Gegner von `me`, wenn er jetzt ziehen dürfte? Matt in einem Zug zuerst, dann je Figur der beste Schlagzug. */
export function threatMoves(fen: string, me: Color): Win[] {
  const f = withTurn(fen, opposite(me))
  if (!f) return []
  const mate = mateInOne(f)
  if (mate) return [{ move: mate, gain: 100 }]
  const best = new Map<Square, Win>()
  for (const w of winningCaptures(f)) if (!best.has(w.move.to)) best.set(w.move.to, w)
  return [...best.values()]
}
