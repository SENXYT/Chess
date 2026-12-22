import { createRequire } from 'node:module'
import { UciEngine, type EngineIO } from '../src/lib/engine'

const require = createRequire(import.meta.url)
interface Raw { processCommand(l: string): void; terminate(): void }

/** Dieselbe Warteschlange wie in der App, nur mit Stockfish in Node. */
export function nodeEngine(): UciEngine {
  return new UciEngine((): EngineIO => {
    let cb: (l: string) => void = () => {}
    const sf = (require('stockfish') as (f: string, cb: (l: string) => void) => Raw)('lite-single', (l) => cb(l))
    return { // Nie aus dem Empfänger heraus sofort senden: Die Engine verträgt keine verschachtelten Befehle.
    post: (l) => setImmediate(() => sf.processCommand(l)), onLine: (f) => (cb = f), terminate: () => sf.terminate() }
  })
}
