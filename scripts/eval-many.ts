import { fork } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { availableParallelism } from 'node:os'

export interface Ev { cp: number | null; mate: number | null; best: string | null; pv: string[] }

/** Bewertet viele Stellungen parallel; Ergebnisse werden in .cache gemerkt. Sicht: Seite am Zug. */
export async function evalMany(fens: string[], nodes: number): Promise<Map<string, Ev>> {
  const file = `.cache/evals-${nodes}.json`
  const cache: Record<string, Ev> = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, Ev>) : {}
  const todo = [...new Set(fens)].filter((f) => !cache[f])
  const n = Math.min(Math.max(1, availableParallelism() - 1), 6, Math.ceil(todo.length / 4) || 1)
  if (todo.length) {
    console.log(`${todo.length} Stellungen mit Stockfish prüfen (${n} Prozesse) …`)
    await Promise.all(
      Array.from({ length: n }, (_, k) => new Promise<void>((res, rej) => {
        const p = fork('scripts/eval-worker.ts', { execArgv: ['--import', 'tsx'] })
        p.on('message', (m: Ev & { fen: string }) => {
          cache[m.fen] = { cp: m.cp, mate: m.mate, best: m.best, pv: m.pv }
        })
        p.on('exit', (c) => (c === 0 ? res() : rej(new Error(`Prüfprozess endete mit ${c}`))))
        p.send({ fens: todo.filter((_, i) => i % n === k), nodes })
      })),
    )
    mkdirSync('.cache', { recursive: true })
    writeFileSync(file, JSON.stringify(cache))
  }
  return new Map(fens.map((f) => [f, cache[f]!]))
}
/** Matt als große Zahl, damit Verluste rechenbar bleiben */
export const cpOf = (e: Ev) => (e.mate !== null ? (e.mate > 0 ? 3000 - e.mate : -3000 - e.mate) : (e.cp ?? 0))
