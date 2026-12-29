import { ENDGAMES, type EndgameDef } from '../data/endgames'
import { db, type EndgameResult } from './db'
import { answerCard, ensureCard } from './srs'
import { byTime } from './time'

/** Eine Aufgabe gilt als geschafft, wenn der letzte Versuch erfolgreich war. */
export function solvedPositions(results: EndgameResult[]): Set<string> {
  const last = new Map<string, boolean>()
  for (const r of byTime(results)) last.set(r.endgameId, r.success)
  return new Set([...last].filter(([, ok]) => ok).map(([id]) => id))
}
export const isDone = (e: EndgameDef, solved: Set<string>) => e.positions.every((_, i) => solved.has(`${e.id}:${i}`))
/** Stufe 2 öffnet sich, wenn alle Grundlagen geschafft sind. */
export const stage2Open = (solved: Set<string>) => ENDGAMES.filter((e) => e.stage === 1).every((e) => isDone(e, solved))

export function nextEndgame(results: EndgameResult[]): { def: EndgameDef; index: number } | null {
  const solved = solvedPositions(results)
  for (const def of ENDGAMES) {
    if (def.stage === 2 && !stage2Open(solved)) continue
    const index = def.positions.findIndex((_, i) => !solved.has(`${def.id}:${i}`))
    if (index >= 0) return { def, index }
  }
  return null
}

export async function recordEndgame(id: string, success: boolean, now = Date.now()): Promise<void> {
  await db.endgameResults.add({ at: now, endgameId: id, success })
  const answer = success ? 'good' : 'again'
  if (!(await answerCard(`eg:${id}`, answer, now))) await ensureCard(`eg:${id}`, 'endgame', { endgameId: id }, answer, now)
}
