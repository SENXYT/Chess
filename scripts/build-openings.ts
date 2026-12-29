// Baut public/data/openings.json aus lichess-org/chess-openings (CC0): Stellungsschlüssel → [ECO, Name].
// Dazu public/data/theorie.json: Stellungsschlüssel → Züge, die in den benannten Varianten vorkommen, häufigste zuerst („Nf3 812,d4 95“).
import { mkdirSync, writeFileSync } from 'node:fs'
import { Chess, posKey } from '../src/lib/chess'

const out: Record<string, [string, string]> = {}
const book: Record<string, Record<string, number>> = {}
for (const vol of 'abcde') {
  const res = await fetch(`https://raw.githubusercontent.com/lichess-org/chess-openings/master/${vol}.tsv`)
  if (!res.ok) throw new Error(`${vol}.tsv: HTTP ${res.status}`)
  for (const line of (await res.text()).trim().split('\n').slice(1)) {
    const [eco, name, pgn] = line.split('\t')
    const c = new Chess()
    c.loadPgn(pgn!)
    out[posKey(c.fen())] = [eco!, name!]
    for (const m of c.history({ verbose: true })) {
      const here = (book[posKey(m.before)] ??= {})
      here[m.san] = (here[m.san] ?? 0) + 1
    }
  }
}
mkdirSync('public/data', { recursive: true })
writeFileSync('public/data/openings.json', JSON.stringify(out))
writeFileSync('public/data/theorie.json', JSON.stringify(Object.fromEntries(Object.entries(book).map(([k, m]) => [k, Object.entries(m).sort((a, b) => b[1] - a[1]).map(([san, n]) => `${san} ${n}`).join(',')]))))
console.log(`${Object.keys(out).length} Eröffnungsstellungen, ${Object.keys(book).length} Stellungen mit Theoriezügen`)
