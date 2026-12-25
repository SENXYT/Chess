import { db, type GameRow } from './db'
import type { Color } from './chess'
import { nameOpening } from './opening-names'
import { getSettings } from './settings'

export interface CurrentGame {
  startFen: string
  moves: string[]
  myColor: Color
  level: number
  coach: boolean
  /** Der Coach ist der Gegner und kommentiert jeden Zug */
  talk?: boolean
  /** Name des Gegners, wenn es ein Coach ist */
  rival?: string
  openingId?: string
  startedAt: number
}
const KEY = 'game:current'
export const saveCurrent = (g: CurrentGame | null) => (g ? db.kv.put({ key: KEY, value: g }) : db.kv.delete(KEY))
export async function loadCurrent(): Promise<CurrentGame | null> {
  return ((await db.kv.get(KEY))?.value as CurrentGame | undefined) ?? null
}

export async function storeComputerGame(g: CurrentGame, result: GameRow['result']): Promise<string> {
  const id = `comp:${g.startedAt}`
  const auto = (await getSettings()).autoAnalyse
  const o = await nameOpening(g.moves, g.startFen).catch(() => null)
  const bot = `${g.rival ?? 'Computer'} (${g.level})`
  await db.games.put({
    id, source: 'computer', at: g.startedAt, addedAt: Date.now(),
    white: g.myColor === 'w' ? 'Ich' : bot, black: g.myColor === 'b' ? 'Ich' : bot,
    ...(g.myColor === 'w' ? { blackElo: g.level } : { whiteElo: g.level }),
    myColor: g.myColor, result, startFen: g.startFen, moves: g.moves, state: auto ? 'running' : 'pending', evals: [],
    ...(o ? { eco: o.eco, openingName: o.name } : {}),
  })
  return id
}
