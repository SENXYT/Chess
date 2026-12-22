/** Prüft, ob die Stufen des Computergegners wirklich stärker werden: Patzerquote und Verlust je Zug auf Stellungen aus Selbstpartien. */
import { Chess, START_FEN, tryMove, type Move } from '../src/lib/chess'
import { LEVELS, pickHuman } from '../src/lib/bot'
import type { EngineLine } from '../src/lib/engine'
import { winPercent } from '../src/lib/eval'
import { nodeEngine } from './node-engine'

let seed = 7
const random = () => ((seed = (seed * 48271) % 2147483647) / 2147483647)
const e = nodeEngine()
const pos: { fen: string; last: Move | null; lines: EngineLine[] }[] = []
const until = Date.now() + 25_000
while (Date.now() < until) {
  let fen = START_FEN, last: Move | null = null
  for (let i = 0; i < 90 && Date.now() < until; i++) {
    const n = new Chess(fen).moves().length
    if (!n) break
    const { lines } = await e.analyse({ fen, multipv: Math.min(30, n), nodes: 60_000 })
    if (!lines.length) break
    const w = winPercent(lines[0]!)
    if (w > 8 && w < 92) pos.push({ fen, last, lines })
    last = tryMove(fen, pickHuman(fen, lines, 700, last, random))!
    fen = last.after
  }
}
let prev = Infinity, bad = 0
console.log(`${pos.length} Stellungen`)
for (const l of LEVELS.filter((x) => x.elo < 1320)) {
  let loss = 0, blunders = 0, n = 0
  for (const p of pos) for (let k = 0; k < 4; k++) {
    const mv = pickHuman(p.fen, p.lines, l.elo, p.last, random)
    const d = winPercent(p.lines[0]!) - winPercent(p.lines.find((x) => x.pv[0] === mv)!)
    loss += d
    if (d >= 15) blunders++
    n++
  }
  const m = loss / n
  const ok = m < prev
  if (!ok) bad++
  prev = m
  console.log(`${ok ? 'ok    ' : 'FEHLER'} ${String(l.elo).padStart(5)}  Verlust je Zug ${m.toFixed(1)} Prozentpunkte, Patzer ${((blunders / n) * 100).toFixed(1)} % (${((blunders / n) * 40).toFixed(1)} je 40 Züge)`)
}
process.exit(bad ? 1 : 0)
