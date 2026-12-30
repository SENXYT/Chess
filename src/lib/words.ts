/** Züge und Figuren in ganzen Worten. Niemand soll Kurzschrift wie „Lxd6“ lesen müssen. */
import { PIECE, type Color, type Move, type PieceSymbol } from './chess'

const own = (m: Move) => PIECE[m.piece].name
/** „Läufer schlägt Springer auf d6, Schach“ */
export function moveWords(m: Move): string {
  const end = m.san.endsWith('#') ? ', Matt' : m.san.endsWith('+') ? ', Schach' : ''
  if (m.san.startsWith('O-O-O')) return `Lange Rochade (König nach ${m.to})${end}`
  if (m.san.startsWith('O-O')) return `Kurze Rochade (König nach ${m.to})${end}`
  const promo = m.promotion ? ` und wird ${m.promotion === 'q' ? 'zur Dame' : `zum ${PIECE[m.promotion].name}`}` : ''
  // Woher, wenn sonst zwei gleiche Figuren gemeint sein könnten
  const from = (m.piece === 'p' && m.captured) || /^[NBRQ][a-h1-8]{1,2}x?[a-h][1-8]/.test(m.san) ? ` von ${m.from}` : ''
  if (m.captured) return `${own(m)}${from} schlägt ${m.captured === 'p' ? 'Bauer' : PIECE[m.captured].name} auf ${m.to}${promo}${end}`
  return `${own(m)}${from} nach ${m.to}${promo}${end}`
}

/** Für mitten im Satz: „Dame schlägt Bauer auf f7 mit Schach“ */
export const inline = (m: Move) => moveWords(m).replace(/, Schach$/, ' mit Schach').replace(/, Matt$/, ' mit Matt')

type Case = 'nom' | 'akk' | 'dat'
const FEM = (t: PieceSymbol) => t === 'q'
/** Eigene oder gegnerische Figur im richtigen Fall: „deinen Springer“, „der gegnerischen Dame“ */
export function pieceOf(t: PieceSymbol, owner: Color, me: Color, k: Case): string {
  const n = t === 'p' && k !== 'nom' ? 'Bauern' : PIECE[t].name
  const mine = owner === me
  if (FEM(t)) return mine ? `${k === 'dat' ? 'deiner' : 'deine'} ${n}` : `${k === 'dat' ? 'der gegnerischen' : 'die gegnerische'} ${n}`
  if (mine) return `${{ nom: 'dein', akk: 'deinen', dat: 'deinem' }[k]} ${n}`
  return `${{ nom: 'der gegnerische', akk: 'den gegnerischen', dat: 'dem gegnerischen' }[k]} ${n}`
}
/** „dem Bauern“, „der Dame“ */
export const withPiece = (t: PieceSymbol) => (FEM(t) ? 'der Dame' : `dem ${t === 'p' ? 'Bauern' : PIECE[t].name}`)
export const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`)
export const cap = (s: string) => s[0]!.toUpperCase() + s.slice(1)
/** Pronomen zur Figur: er/sie, ihn/sie */
export const pron = (t: PieceSymbol, k: 'nom' | 'akk') => (FEM(t) ? 'sie' : k === 'nom' ? 'er' : 'ihn')

const NAME: Record<string, string> = { K: 'König', D: 'Dame', T: 'Turm', L: 'Läufer', S: 'Springer' }
/** Ersetzt deutsche Kurzschrift in Erklärtexten: „droht Sxc6“ → „droht Springer schlägt c6“. */
export function plain(text: string): string {
  return text
    .replace(/(\d+)…\s*(?=[KDTLS]?x?[a-h])/g, '')
    .replace(/\b([KDTLS])([a-h1-8])?(x)?([a-h][1-8])([+#])?/g, (_, p: string, _from, x, sq: string, end) => `${NAME[p]}${x ? ' schlägt' : ''} ${sq}${end === '#' ? ' matt' : end ? ' mit Schach' : ''}`)
    .replace(/\b([Mm]it )?[a-h][1-8]-([a-h][1-8])/g, (_, mit, sq: string) => `${mit ? `${mit}dem Bauernzug` : 'Bauer'} nach ${sq}`)
    .replace(/\b[a-h]x([a-h][1-8])/g, 'Bauer schlägt $1')
    .replace(/\bO-O-O\b/g, 'lange Rochade')
    .replace(/\bO-O\b/g, 'kurze Rochade')
}
