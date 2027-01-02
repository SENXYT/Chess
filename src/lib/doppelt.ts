import type { GameRow, SrsCard, TrainerDb } from './db'

/** Kopierte Partien haben manchmal keinen Link. Dann zählen Spieler, Züge und der Tag. */
const DAY = 86_400_000
const textKey = (x: GameRow) => `${x.white}|${x.black}|${x.moves.join(' ')}`.toLowerCase()
export const sameGame = (d: TrainerDb, g: GameRow): Promise<GameRow | undefined> => {
  const key = textKey(g)
  return d.games.where('at').between(g.at - DAY, g.at + DAY).filter((x) => x.id !== g.id && x.source !== 'computer' && !(x.url && g.url) && textKey(x) === key).first()
}

const reviewed = (c: SrsCard) => (c.fsrs.last_review ? new Date(c.fsrs.last_review).getTime() : 0)

/**
 * Hat ein Gerät eine Partie kopiert und das andere sie automatisch geladen, liegt sie nach dem Abgleich zweimal da.
 * Es bleibt immer die geladene, so kommen alle Geräte zum selben Ergebnis. Auswertung und Übungsstand ziehen mit um.
 */
export async function mergeDoubles(d: TrainerDb): Promise<void> {
  const ids = new Set(await d.games.toCollection().primaryKeys())
  for (const id of ids) {
    if (!id.startsWith('pgn:')) continue
    const n = id.slice(4)
    const copy = (await d.games.get(id))!
    const twinId = copy.url ? [`lichess:${n}`, `chesscom:${n}`].find((x) => ids.has(x)) : (await sameGame(d, copy))?.id
    const keep = twinId && (await d.games.get(twinId))
    if (!keep || !(keep.url || copy.url)) continue // zwei Kopien ohne Link: Welche bleibt, wäre Zufall
    await absorb(d, copy, keep)
  }
}

async function absorb(d: TrainerDb, copy: GameRow, keep: GameRow): Promise<void> {
  const same = copy.myColor === keep.myColor && copy.startFen === keep.startFen && copy.moves.join(' ') === keep.moves.join(' ')
  const takeReport = same && copy.state === 'done' && keep.state !== 'done'
  const seen = Math.max(copy.reviewedAt ?? 0, keep.reviewedAt ?? 0)
  await d.games.put({
    ...keep,
    ...(takeReport ? { state: 'done' as const, evals: copy.evals, report: copy.report } : {}),
    ...(seen ? { reviewedAt: seen } : {}),
  })
  const cards = await d.cards.where('id').startsWith(`mi:${copy.id}:`).toArray()
  for (const c of cards) {
    // Schon ausgewertet heißt: Fehlende Übungen sind absichtlich weg. Nur Geübtes zieht dann noch um.
    if (same && c.mistake && (takeReport || reviewed(c))) {
      const id = `mi:${keep.id}:${c.mistake.ply}`
      const there = await d.cards.get(id)
      if (!there || reviewed(there) < reviewed(c)) await d.cards.put({ ...c, id, mistake: { ...c.mistake, gameId: keep.id } })
    }
  }
  await d.cards.bulkDelete(cards.map((c) => c.id))
  await d.games.delete(copy.id)
}
