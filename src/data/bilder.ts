import { Chess, playMoves, START_FEN, type Color } from '../lib/chess'

/** Stellung für ein Bild in der App. Alle sind aus echten Zugfolgen erreichbar (`tests/bilder.test.ts`). */
export interface Picture { fen: string; side?: Color; arrows?: { from: string; to: string; bad?: boolean }[]; marks?: string[]; /** Felder, die im Ausschnitt zu sehen sein sollen */ focus?: string[]; label: string }

const after = (moves: string) => playMoves(START_FEN, moves.split(' ')).at(-1)!.after

/** Der Springer greift König und Turm zugleich an. */
export const GABEL: Picture = {
  fen: after('e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Qh4 Nc3 Bb4 Be2 Qxe4 Nb5 Bxc3+ bxc3 Nf6 Nxc7+'),
  arrows: [{ from: 'c7', to: 'a8' }, { from: 'c7', to: 'e8' }],
  label: 'Ein weißer Springer greift König und Turm gleichzeitig an',
}
/** Schottisch nach dem vierten Zug */
export const EROEFFNUNG: Picture = { fen: after('e4 e5 Nf3 Nc6 d4 exd4 Nxd4'), label: 'Eröffnung: Schottisch' }
/** Der Turm setzt auf der Grundreihe matt, der König hilft. */
export const ENDSPIEL: Picture = { fen: (() => { const c = new Chess('4k3/8/4K3/8/8/8/8/7R w - - 0 1'); c.move('Rh8#'); return c.fen() })(), label: 'Matt mit Turm und König' }
/** Die schwarze Dame steht ungedeckt und kann geschlagen werden. */
export const HAENGT: Picture = { fen: after('e4 e5 Nf3 Qg5'), arrows: [{ from: 'f3', to: 'g5' }], label: 'Der weiße Springer kann die schwarze Dame schlagen' }
/** Springer nach g5 verliert den Springer an die Dame. */
export const FEHLER: Picture = { fen: after('e4 e5 Nf3 d6 Bc4 Bg4'), arrows: [{ from: 'f3', to: 'g5', bad: true }], label: 'Ein schlechter Zug: Der Springer geht nach g5 und kann dort geschlagen werden' }
export const FELD: Picture = { fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: ['e5'], label: 'Das Feld e5 ist markiert' }
export const ANFANG: Picture = { fen: START_FEN, label: 'Grundstellung' }
