// Baut public/data/openings.json aus lichess-org/chess-openings (CC0): Stellungsschlüssel → [ECO, Name]
import { mkdirSync, writeFileSync } from 'node:fs'
import { Chess, posKey } from '../src/lib/chess'

const out: Record<string, [string, string]> = {}
for (const vol of 'abcde') {
  const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${vol}.tsv`)
  if (!res.ok) throw new Error(`${vol}.tsv: HTTP ${res.status}`)
  for (const line of (await res.text()).trim().split('\n').slice(1)) {
    const [eco, name, pgn] = line.split('\t')
    const c = new Chess()
    c.loadPgn(pgn!)
    out[posKey(c.fen())] = [eco!, name!]
  }
}
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/openings.json', JSON.stringify(out))
console.log(`${Object.keys(out).length} Eröffnungsstellungen`)
