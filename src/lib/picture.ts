import { EROEFFNUNG, FEHLER, GABEL, HAENGT, type Picture } from '../data/bilder'
import { endgameById } from '../data/endgames'
import { SIGNATURE, openingById } from '../data/openings'
import { playMoves, START_FEN, tryMove, turnOf } from './chess'
import type { SrsCard } from './db'
import { dueOpeningItems } from './openings-store'
import type { Block } from './plan'
import { puzzleStart } from './puzzles'
import { dueCards } from './srs'

export function mistakePicture(c: SrsCard | undefined): Picture | null {
  const d = c?.mistake
  const m = d && tryMove(d.fen, d.played)
  return d && m ? { fen: d.fen, side: turnOf(d.fen), arrows: [{ from: m.from, to: m.to, bad: true }], label: 'Stellung aus einer deiner Partien, der rote Pfeil zeigt deinen Zug von damals' } : null
}

export function puzzlePicture(c: SrsCard | undefined): Picture | null {
  if (!c?.puzzle) return null
  const m = puzzleStart(c.puzzle)
  return { fen: m.after, side: m.color === 'w' ? 'b' : 'w', label: 'Stellung aus einer deiner Aufgaben' }
}

/** Bild zum nächsten Block im Tagesplan. Steht die erste Stellung schon fest, ist es genau diese, ohne die Lösung zu verraten. */
export async function blockPicture(b: Block, now = Date.now()): Promise<Picture> {
  switch (b.kind) {
    case 'puzzle-review':
      return puzzlePicture((await dueCards(['puzzle'], now))[0]) ?? GABEL
    case 'mistake-review':
      return mistakePicture((await dueCards(['mistake'], now))[0]) ?? FEHLER
    case 'opening-review': {
      const it = (await dueOpeningItems(undefined, now))[0]
      return it ? { fen: it.fen, side: it.color, label: `Stellung aus ${it.openingName}` } : EROEFFNUNG
    }
    case 'opening-new': {
      const def = openingById(b.openingId!)
      const last = def && playMoves(START_FEN, SIGNATURE[def.id] ?? []).at(-1)
      return def && last ? { fen: last.after, side: def.color, focus: [last.from, last.to, 'd4', 'e4', 'd5', 'e5'], label: `So beginnt ${def.name}` } : EROEFFNUNG
    }
    case 'endgame':
    case 'endgame-review': {
      const [id, n] = b.endgameId!.split(':')
      const p = endgameById(id!)?.positions[Number(n ?? 0)]
      return p ? { fen: p.fen, side: p.me, label: b.title } : GABEL
    }
    case 'check':
    case 'hanging':
      return HAENGT
    case 'game':
      return EROEFFNUNG
    default:
      return GABEL
  }
}
