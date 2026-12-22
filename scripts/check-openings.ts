/** Prüft jede Variante: Regeln, Erklärungen, Einheitlichkeit und – mit Stockfish – jeden eigenen Zug und jede Endstellung. */
import { OPENINGS } from '../src/data/openings'
import { Chess, toGerman, turnOf } from '../src/lib/chess'
import { buildSteps, openingLines, parseMoves } from '../src/lib/repertoire'
import { cpOf, evalMany } from './eval-many'

const QUICK = 100_000
const DEEP = 1_000_000
const MAX_LOSS = 80
const problems: string[] = []
const notes: string[] = []
const fens: string[] = []
const all = OPENINGS.map((o) => ({ o, lines: openingLines(o) }))

for (const { o, lines } of all) {
  new Chess(o.structure.fen)
  for (const t of o.traps) buildSteps(parseMoves(t.moves), o.color)
  const mine = new Map<string, string>()
  for (const l of lines) {
    const own = l.steps.filter((s) => s.mine).length
    if (own < 4 || own > 10) problems.push(`${l.id}: ${own} eigene Züge`)
    for (const s of l.steps) {
      fens.push(s.fenBefore, s.fenAfter)
      if (!s.mine) continue
      if (!s.why) problems.push(`${l.id}: keine Erklärung für ${s.san}`)
      const old = mine.get(s.key)
      if (old && old !== s.san) problems.push(`${l.id}: in derselben Stellung einmal ${old}, einmal ${s.san}`)
      mine.set(s.key, s.san)
    }
  }
}
const ev = await evalMany(fens.filter((f) => new Chess(f).moves().length), QUICK)
// Auffällige Züge und alle verdächtigen Endstellungen gründlich nachrechnen
const deep: string[] = []
for (const { o, lines } of all)
  for (const l of lines) {
    const view = (fen: string) => (turnOf(fen) === o.color ? 1 : -1) * cpOf(ev.get(fen)!)
    for (const s of l.steps) if (s.mine && ev.has(s.fenAfter) && view(s.fenBefore) - view(s.fenAfter) > 45) deep.push(s.fenBefore, s.fenAfter)
    const end = l.steps[l.steps.length - 1]!.fenAfter
    if (ev.has(end) && view(end) < -45) deep.push(end)
  }
for (const [k, v] of await evalMany(deep, DEEP)) ev.set(k, v)
for (const { o, lines } of all)
  for (const l of lines) {
    const view = (fen: string) => (turnOf(fen) === o.color ? 1 : -1) * cpOf(ev.get(fen)!)
    const limit = l.gambit ? 130 : MAX_LOSS
    for (const s of l.steps) {
      if (!s.mine || !ev.has(s.fenAfter)) continue
      const loss = view(s.fenBefore) - view(s.fenAfter)
      const best = new Chess(s.fenBefore)
      const b = ev.get(s.fenBefore)!.best!
      const txt = `${l.id} (${l.name}): ${s.fenBefore.split(' ')[5]}. ${toGerman(s.san)} verliert ${(loss / 100).toFixed(2)} – besser ${toGerman(best.move({ from: b.slice(0, 2), to: b.slice(2, 4), promotion: b[4] }).san)}`
      if (loss > limit) problems.push(txt)
      else if (loss > 50) notes.push(txt)
    }
    const end = l.steps[l.steps.length - 1]!.fenAfter
    const v = ev.has(end) ? view(end) : 3000
    if (v < -(l.gambit ? 130 : MAX_LOSS)) problems.push(`${l.id} (${l.name}): Endstellung ${(v / 100).toFixed(2)} für dich`)
    if (process.argv.includes('-v')) console.log(l.id.padEnd(7), (v / 100).toFixed(2).padStart(6), l.name)
  }
if (notes.length) console.log('\nHinweise (erlaubt, aber nicht ideal):\n' + notes.join('\n'))
console.log(`\n${all.reduce((n, x) => n + x.lines.length, 0)} Varianten geprüft, ${problems.length} Probleme`)
if (problems.length) {
  console.log(problems.join('\n'))
  process.exit(1)
}
