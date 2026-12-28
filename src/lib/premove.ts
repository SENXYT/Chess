/** Vorgezogene Züge: gespielt, während der Gegner noch überlegt. Erst wenn man am Zug ist, zeigt sich, ob sie erlaubt sind. */
import { tryMove, type Move } from './chess'

export interface Premove { from: string; to: string }

const index = (sq: string) => (8 - Number(sq[1])) * 8 + sq.charCodeAt(0) - 97

/** König von e1/e8 mindestens zwei Felder zur Seite: Rochade, auch wenn er auf dem Turm landet. */
const castling = (piece: string | undefined, { from, to }: Premove) =>
  piece?.toLowerCase() === 'k' && from === (piece === 'K' ? 'e1' : 'e8') && from[1] === to[1] && Math.abs(from.charCodeAt(0) - to.charCodeAt(0)) >= 2

function unpack(fen: string): (string | null)[] {
  return fen.split(' ')[0]!.replace(/\//g, '').split('').flatMap((c) => (/\d/.test(c) ? Array<null>(Number(c)).fill(null) : [c]))
}

/** Hängt einen Zug an. Bei der Rochade zählt das Feld, auf dem der König landet, auch wenn er auf den Turm gezogen wurde. */
export function addPremove(fen: string, list: Premove[], p: Premove): Premove[] {
  const piece = unpack(withPremoves(fen, list))[index(p.from)] ?? undefined
  return [...list, castling(piece, p) ? { from: p.from, to: (p.to > p.from ? 'g' : 'c') + p.from[1] } : p]
}

/** Die Stellung so, wie sie mit den vorgezogenen Zügen aussähe. Nur zum Anzeigen: Wer am Zug ist, bleibt gleich. */
export function withPremoves(fen: string, list: Premove[]): string {
  if (!list.length) return fen
  const b = unpack(fen)
  for (const p of list) {
    const piece = b[index(p.from)]
    if (!piece) continue
    b[index(p.from)] = null
    if (castling(piece, p)) {
      const right = p.to > p.from, rank = p.from[1]
      b[index((right ? 'h' : 'a') + rank)] = null
      b[index((right ? 'g' : 'c') + rank)] = piece
      b[index((right ? 'f' : 'd') + rank)] = piece === 'K' ? 'R' : 'r'
    } else b[index(p.to)] = /p/i.test(piece) && /[18]/.test(p.to[1]!) ? (piece === 'P' ? 'Q' : 'q') : piece
  }
  const rows = Array.from({ length: 8 }, (_, r) => b.slice(r * 8, r * 8 + 8).map((x) => x ?? '1').join('').replace(/1+/g, (x) => String(x.length)))
  return [rows.join('/'), ...fen.split(' ').slice(1)].join(' ')
}

/** Der vorgezogene Zug in der echten Stellung, null = nicht (mehr) erlaubt. Bauern werden zur Dame. */
export function playPremove(fen: string, p: Premove): Move | null {
  const to = castling(unpack(fen)[index(p.from)] ?? undefined, p) ? (p.to > p.from ? 'g' : 'c') + p.from[1] : p.to
  return tryMove(fen, p.from + to) ?? tryMove(fen, `${p.from}${to}q`)
}
