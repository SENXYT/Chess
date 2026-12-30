/**
 * Gründe für ruhige Züge, bei denen weder Matt noch Material im Spiel ist. Auch hier wird alles auf dem Brett und in der
 * gerechneten Fortsetzung nachgezählt. So ein Grund macht aus einem Zug nie einen Fehler (`Explanation.clear` bleibt falsch).
 */
import { Chess, opposite, PIECE, playMoves, SQUARES_ALL, type Color, type Move, type Square } from './chess'
import { hangingSquares, mateInOne, withTurn } from './facts'
import { cap, inline, moveWords, pieceOf, pron } from './words'

const board = (fen: string) => new Chess(fen, { skipValidation: true })
const PLIES = 6
const SMALL = 250

/** Droht diese Seite nach ihrem Zug Matt im nächsten Zug? */
function mateThreat(m: Move): Move | null {
  if (m.san.endsWith('#') || m.san.endsWith('+')) return null
  const again = withTurn(m.after, m.color)
  return again ? mateInOne(again) : null
}

/** Greift der Zug mit einer billigeren Figur etwas Wertvolleres neu an, das dann gleich wegzieht? */
function chased(foeMove: Move | undefined, answer: Move | undefined): boolean {
  if (!foeMove || !answer || foeMove.captured || (answer.captured && answer.captured !== 'p') || answer.san.includes('+') || 'pk'.includes(answer.piece)) return false
  if (PIECE[answer.piece].value <= PIECE[foeMove.piece].value) return false
  return board(foeMove.after).attackers(answer.from, foeMove.color).includes(foeMove.to) && !board(foeMove.before).attackers(answer.from, foeMove.color).includes(foeMove.from)
}

const rights = (fen: string, c: Color) => fen.split(' ')[2]!.replace(c === 'w' ? /[^KQ]/g : /[^kq]/g, '')
/** Muss der König ziehen, bevor er rochieren konnte? Nur im Schach muss er wirklich. */
const kingWalks = (line: Move[], c: Color) => line.some((m) => m.color === c && m.piece === 'k' && !m.san.startsWith('O') && !m.captured && rights(m.before, c) !== '' && board(m.before).isCheck())

/** Auf wie vielen Linien stehen zwei eigene Bauern hintereinander? */
function doubled(fen: string, c: Color): number {
  const files = board(fen).findPiece({ type: 'p', color: c }).map((sq) => sq[0]!)
  return files.length - new Set(files).size
}
/** Schlägt ein Bauer zurück, und danach stehen zwei Bauern hintereinander? Gibt das Feld zurück. */
function doubling(line: Move[], c: Color): Square | null {
  const m = line.find((x, i) => i > 0 && x.color === c && x.piece === 'p' && x.captured && line[i - 1]!.to === x.to && doubled(x.after, c) > doubled(x.before, c))
  // Nur, wenn es am Ende der Fortsetzung noch so ist
  return m && doubled(line.at(-1)!.after, c) > doubled(line[0]!.before, c) ? m.to : null
}

/** So viele Felder erreicht ein Springer dort höchstens */
const knightReach = (sq: Square) => [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]]
  .filter(([f, r]) => { const x = sq.charCodeAt(0) - 97 + f!, y = Number(sq[1]) - 1 + r!; return x >= 0 && x < 8 && y >= 0 && y < 8 }).length
const HOME: Record<Color, Partial<Record<string, string[]>>> = { w: { n: ['b1', 'g1'], b: ['c1', 'f1'] }, b: { n: ['b8', 'g8'], b: ['c8', 'f8'] } }
/** Startfelder der schweren Figuren: Sie sollen gar nicht so früh heraus. */
const START: Record<Color, Partial<Record<string, string[]>>> = { w: { q: ['d1'], r: ['a1', 'h1'] }, b: { q: ['d8'], r: ['a8', 'h8'] } }
const atHome = (m: Move) => HOME[m.color][m.piece]?.includes(m.from) ?? false

/** Warum ist dieser ruhige Zug nicht so gut? null = kein nachprüfbarer Grund. Was mit dem besseren Zug genauso käme, zählt nicht. `lost` = Verlust in Hundertstel Bauern: Eine Kleinigkeit erklärt keinen schweren Fehler. */
export function quietWeak(played: Move, bestPv: string[], replyPv: string[], me: Color, lost = 0, compare: string[] = []): string | null {
  const mover = played.color, foe = opposite(mover), mine = mover === me
  const line = playMoves(played.after, replyPv.slice(0, PLIES)), better = playMoves(played.before, (bestPv.length ? bestPv : compare).slice(0, PLIES + 1))
  // Zum bloßen Vergleichen gegeben: Dann nichts sagen, was den besseren Zug verrät
  const best = bestPv.length ? better[0] : undefined
  const reply = line[0]
  const answers = `${foe === me ? 'Du kannst antworten' : 'Der Gegner antwortet'}: ${reply ? moveWords(reply) : ''}.`

  // 1. Mattdrohung, die der bessere Zug nicht zulässt
  const threats = (l: Move[]) => l.filter((m) => m.color === foe).slice(0, 2).map((m) => ({ m, mate: mateThreat(m) })).find((x) => x.mate)
  const threat = threats(line)
  const old = withTurn(played.before, foe)
  if (threat && !threats(better) && !(old && mateInOne(old)))
    return `${threat.m === reply ? `${answers} Damit ${foe === me ? 'drohst du' : 'droht er'}` : `Kurz darauf ${foe === me ? 'drohst du' : 'droht der Gegner'}`} Matt: ${moveWords(threat.mate!)}.`

  // 2. Eine Figur wird vertrieben und verliert Zeit
  if (!chased(better[1], better[2]) && !chased(better[3], better[4])) {
    const i = [0, 2].find((k) => chased(line[k], line[k + 1]))
    const p = i === undefined ? undefined : line[i + 1]!
    if (p) return `${i === 0 ? answers : `Kurz darauf ${foe === me ? 'spielst du' : 'spielt der Gegner'} ${inline(line[i!]!)}.`} Das greift ${pieceOf(p.piece, mover, me, 'akk')} auf ${p.from} an, und ${pron(p.piece, 'nom')} muss ${i === 0 ? (p.from === played.to ? 'gleich wieder ziehen' : 'gleich ziehen') : (p.from === played.to ? 'dort wieder weg' : 'dort weg')}.`
  }
  // 3. Der König muss laufen
  if (rights(played.after, mover) && kingWalks(line.slice(0, 4), mover) && better.length && !kingWalks(better.slice(0, 5), mover))
    return `Kurz darauf muss ${mine ? 'dein König' : 'der gegnerische König'} ziehen. Dann ${mine ? 'darfst du' : 'darf der Gegner'} nicht mehr rochieren.`
  if (lost > SMALL) return null
  // 4. Die Bauern gehen kaputt
  const at = line.length ? doubling([played, ...line], mover) : null
  if (at && !doubling(better, mover)) return `Nach dem Tausch auf ${at} stehen zwei ${mine ? 'deiner' : 'gegnerische'} Bauern hintereinander. Sie können sich nicht gegenseitig decken.`

  if (!best || played.captured || best.san === played.san) return null
  // 5. Dieselbe Figur, aber ein schlechteres Feld
  if (played.piece === 'n' && best.piece === 'n' && best.from === played.from && knightReach(best.to) >= knightReach(played.to) + 2)
    return `Auf ${played.to} erreicht der Springer höchstens ${knightReach(played.to)} Felder. Weiter in der Mitte wären es mehr.`
  // 6. Eröffnung: Es stehen noch Figuren zu Hause
  if (Number(played.before.split(' ')[5]) <= 12 && (best.san.startsWith('O') || atHome(best)) && !played.san.includes('+') && !played.san.startsWith('O') && !atHome(played)) {
    const what = best.san.startsWith('O') ? 'den König in Sicherheit zu bringen' : 'eine neue Figur ins Spiel zu bringen'
    if (played.piece === 'p' && /[abgh]/.test(played.to[0]!)) return `${/[ah]/.test(played.to[0]!) ? 'Der Bauer am Rand' : 'Dieser Bauer'} hat Zeit. Wichtiger war es, ${what}.`
    if (played.piece !== 'p' && played.piece !== 'k') return `${cap(pieceOf(played.piece, mover, me, 'nom'))} ${START[mover][played.piece]?.includes(played.from) ? 'hat noch Zeit' : 'war schon im Spiel'}. Wichtiger war es, ${what}.`
  }
  return null
}

/** Was bringt dieser ruhige Zug? null = nichts, was sich auf dem Brett zeigen lässt. */
export function quietGood(m: Move, me: Color): string | null {
  if (m.captured || m.san.endsWith('+')) return null
  const mover = m.color, foe = opposite(mover)
  const b = board(m.before), a = board(m.after)
  const by = (c: Chess, sq: Square) => c.attackers(sq, mover)
  const pieces = (c: Color) => SQUARES_ALL.filter((sq) => { const p = a.get(sq); return p?.color === c && !'pk'.includes(p.type) })
    .sort((x, y) => PIECE[a.get(y)!.type].value - PIECE[a.get(x)!.type].value)
  const safe = !hangingSquares(m.after, mover)?.includes(m.to)
  // Greift etwas Ungedecktes oder Wertvolleres neu an, oder bietet einen Tausch an
  const worth = (sq: Square) => PIECE[a.get(sq)!.type].value
  const target = safe ? pieces(foe).find((sq) => by(a, sq).includes(m.to) && by(b, sq).length === 0) : undefined
  if (target && (worth(target) > PIECE[m.piece].value || a.attackers(target, foe).length === 0)) return `Der Zug greift ${pieceOf(a.get(target)!.type, foe, me, 'akk')} auf ${target} an.`
  if (target && a.get(target)!.type === m.piece) return `Der Zug bietet einen Tausch an: ${pieceOf(m.piece, mover, me, 'nom')} gegen ${pieceOf(m.piece, foe, me, 'akk')}.`
  // Deckt eine angegriffene eigene Figur, die bisher niemand gedeckt hat
  const guarded = [...pieces(mover), ...a.findPiece({ type: 'p', color: mover })].find((sq) => sq !== m.to && b.get(sq)?.color === mover && a.attackers(sq, foe).length > 0 && by(a, sq).includes(m.to) && by(b, sq).length === 0)
  if (guarded) return `Der Zug deckt ${pieceOf(a.get(guarded)!.type, mover, me, 'akk')} auf ${guarded}. Den hatte noch niemand gedeckt.`.replace(/(Dame auf ..\.) Den/, '$1 Die')
  // Turm auf eine offene Linie
  const pawns = [...a.findPiece({ type: 'p', color: 'w' }), ...a.findPiece({ type: 'p', color: 'b' })]
  if (m.piece === 'r' && m.to[0] !== m.from[0] && !pawns.some((sq) => sq[0] === m.to[0]) && pawns.some((sq) => sq[0] === m.from[0])) return 'Auf dieser Linie steht kein Bauer mehr. Der Turm kann von hier weit ins Brett hinein.'
  // Mehr Felder als vorher
  if ('nb'.includes(m.piece) && safe) {
    const reach = (c: Chess, sq: Square) => SQUARES_ALL.filter((x) => c.get(x)?.color !== mover && by(c, x).includes(sq)).length
    const now = reach(a, m.to), was = reach(b, m.from)
    if (now >= was + 3) return `${cap(pieceOf(m.piece, mover, me, 'nom'))} erreicht von hier ${now} Felder statt ${was}.`
  }
  return null
}
