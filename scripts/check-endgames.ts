/** Prüft jede Endspielstellung mit Stockfish auf das versprochene Ergebnis. */
import { ENDGAMES } from '../src/data/endgames'
import { legalPosition, turnOf } from '../src/lib/chess'
import { cpOf, evalMany } from './eval-many'

const all = ENDGAMES.flatMap((e) => e.positions.map((p) => ({ e, p })))
for (const { p } of all) if (!legalPosition(p.fen)) throw new Error('Unmögliche Stellung: ' + p.fen)
const ev = await evalMany(all.map((x) => x.p.fen), 2_500_000)
let bad = 0
for (const { e, p } of all) {
  const v = (turnOf(p.fen) === p.me ? 1 : -1) * cpOf(ev.get(p.fen)!)
  const ok = p.goal === 'win' ? v > 500 : Math.abs(v) < 60
  if (!ok) bad++
  console.log(`${ok ? 'ok    ' : 'FEHLER'} ${e.id.padEnd(14)} ${p.goal === 'win' ? 'Gewinn' : 'Remis '} ${(v / 100).toFixed(2).padStart(7)}  ${p.fen}`)
}
console.log(`\n${all.length} Endspiele geprüft, ${bad} Probleme`)
process.exit(bad ? 1 : 0)
