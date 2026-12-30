/**
 * Baut public/data/antworten.json: Was spielen Gegner auf Anfängerniveau in den Stellungen der App-Eröffnungen sonst noch, und was ist die beste Antwort?
 * Häufigkeiten: Anfang der Lichess-Partiedatenbank (CC0), beide Spieler unter 1300. Antworten: Stockfish.
 * Aufruf: npm run data:replies            zählt (oder nimmt .cache/antworten-zahlen.json) und rechnet
 *         npm run data:replies -- 2026-11 3000   anderer Monat, so viele Megabyte der gepackten Datei
 */
import { fork } from 'node:child_process'
import { createWriteStream, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { zstdDecompressSync } from 'node:zlib'
import { OPENINGS } from '../src/data/openings'
import { opponentTurns, replyKind, type Reply } from '../src/lib/antworten'
import { posKey, START_FEN, tryMove, uciOf, type Color, type Move } from '../src/lib/chess'
import { openingLines } from '../src/lib/repertoire'
import { cpOf, evalMany } from './eval-many'

const [month = '2026-11', megabytes = '1200'] = process.argv.slice(2)
const GAMES = `.cache/lichess-partien-${month}.pgn.zst`
const COUNTS = '.cache/antworten-zahlen.json'
const MAX_ELO = 1300
/** So viele Halbzüge weit wird eine Partie verfolgt, so viele Stellungen passen in den Speicher */
const DEPTH = 22, MAX_NODES = 1_500_000, PROCS = 3
type Counts = Record<string, Record<string, number>>
/** `seen` nur für Stellungen aus den Eröffnungen der App */
interface Node { fen: string; seen: Map<string, number> | null; next: Map<string, string | null> }

/** Die Datei besteht aus vielen Blöcken, vor jedem steht seine Länge. Der letzte, angeschnittene fällt weg. */
async function* blocks(path: string, part: number): AsyncGenerator<Buffer> {
  const f = await open(path)
  const { size } = await f.stat()
  const head = Buffer.alloc(12)
  for (let at = 0, i = 0; at + 12 < size; i++) {
    await f.read(head, 0, 12, at)
    if (head.readUInt32LE(0) >>> 4 !== 0x184d2a5 || head.readUInt32LE(4) !== 4) throw new Error('Unerwarteter Aufbau der Datei')
    const length = head.readUInt32LE(8)
    if (at + 12 + length > size) break
    if (i % PROCS === part) {
      const block = Buffer.alloc(length)
      await f.read(block, 0, length, at + 12)
      yield zstdDecompressSync(block, { maxOutputLength: 1e9 })
    }
    at += 12 + length
  }
  await f.close()
}

async function download() {
  if (existsSync(GAMES)) return
  console.log(`Lade die ersten ${megabytes} MB`)
  const res = await fetch(`https://database.lichess.org/standard/lichess_db_standard_rated_${month}.pgn.zst`, { headers: { Range: `bytes=0-${Number(megabytes) * 1e6}` } })
  if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`)
  await pipeline(Readable.fromWeb(res.body as never), createWriteStream(`${GAMES}.part`))
  renameSync(`${GAMES}.part`, GAMES)
}

/** Zählt in jedem dritten Block, wie es in den Stellungen der App-Eröffnungen weitergeht. */
async function count(part: number): Promise<Counts> {
  // Jeder Zug wird je Stellung nur einmal gerechnet. Partien werden bis zum Ende der Eröffnung verfolgt, so zählen auch Zugumstellungen.
  const nodes = new Map<string, Node>()
  for (const o of OPENINGS) for (const l of openingLines(o)) for (const s of l.steps) for (const x of [{ key: s.key, fen: s.fenBefore }, { key: posKey(s.fenAfter), fen: s.fenAfter }]) if (!nodes.has(x.key)) nodes.set(x.key, { fen: x.fen, seen: new Map(), next: new Map() })
  const start = posKey(START_FEN)
  let games = 0, used = 0, w = 0, b = 0, fine = false
  const line = (x: string) => {
    if (x.startsWith('[')) {
      if (x.startsWith('[WhiteElo')) w = Number(x.slice(11, -2))
      else if (x.startsWith('[BlackElo')) b = Number(x.slice(11, -2))
      else if (x.startsWith('[Event ')) fine = !/bullet/i.test(x)
      return
    }
    if (!x.startsWith('1.')) return
    games++
    if (!fine || !(w < MAX_ELO && b < MAX_ELO)) return
    used++
    let key = start, ply = 0
    for (const san of x.slice(0, 1500).replace(/\{[^}]*\}?/g, '').replace(/\d+\.+/g, '').split(/\s+/)) {
      if (!san) continue
      const n: Node | undefined = nodes.get(key)
      if (!n || ply++ >= DEPTH) return
      const m = san.replace(/[?!]+$/, '')
      let next: string | null | undefined = n.next.get(m)
      if (next === undefined) {
        const t = tryMove(n.fen, m)
        next = t && posKey(t.after)
        n.next.set(m, next)
        if (t && !nodes.has(next!) && nodes.size < MAX_NODES) nodes.set(next!, { fen: t.after, seen: null, next: new Map() })
      }
      if (!next) return
      n.seen?.set(m, (n.seen.get(m) ?? 0) + 1)
      key = next
    }
  }
  for await (const block of blocks(GAMES, part)) {
    fine = false // Am Rand eines Blocks ist eine Partie zerschnitten, sie fällt weg.
    for (const x of block.toString('latin1').split('\n').slice(0, -1)) line(x)
  }
  console.log(`${games} Partien gelesen, ${used} gezählt`)
  return Object.fromEntries([...nodes].filter(([, n]) => n.seen).map(([k, n]) => [k, Object.fromEntries([...n.seen!].sort((x, y) => y[1] - x[1]))]))
}

mkdirSync('.cache', { recursive: true })
if (process.send) {
  process.send(await count(Number(process.env.TEIL)))
  process.exit(0)
}
if (!existsSync(COUNTS)) {
  await download()
  const parts = await Promise.all(Array.from({ length: PROCS }, (_, i) => new Promise<Counts>((ok, no) => {
    const p = fork(process.argv[1]!, process.argv.slice(2), { execArgv: ['--import', 'tsx', '--max-old-space-size=4000'], env: { ...process.env, TEIL: String(i) } })
    p.on('message', (c) => ok(c as Counts))
    p.on('exit', (c) => c && no(new Error(`Zählen endete mit ${c}`)))
  })))
  const sum: Counts = {}
  for (const c of parts) for (const [k, m] of Object.entries(c)) for (const [san, n] of Object.entries(m)) (sum[k] ??= {})[san] = (sum[k]![san] ?? 0) + n
  writeFileSync(COUNTS, JSON.stringify(sum))
}
const counts = JSON.parse(readFileSync(COUNTS, 'utf8')) as Counts

/** Mindestens so oft und in so viel Prozent der Partien gespielt. Fehler, die sich bestrafen lassen, stehen schon früher dabei.
 * Ist die Variante zu Ende, zählen nur solche Fehler, und es genügen weniger Partien. */
const MIN_GAMES = 20, MIN_GAMES_END = 8, MIN_SHARE = 4, MIN_BAD = 1, MAX_MOVES = 6
const NODES = 600_000
/** So viel (Hundertstel eines Bauern) darf der gelernte Zug schwächer sein als der beste, damit „spiel weiter wie gelernt“ gilt */
const NORMAL = 35

interface Spot { fen: string; me: Color; own: Set<string>; next: Set<string>; moves: { m: Move; share: number }[] }
const spots = new Map<string, Spot>()
/** eigene Züge je Farbe und Stellung, für Zugumstellungen */
const mine = new Map<string, string>()
for (const o of OPENINGS)
  for (const l of openingLines(o)) {
    for (const s of l.steps) if (s.mine) mine.set(`${o.color}|${s.key}`, s.san)
    for (const s of opponentTurns(l)) {
      const spot = spots.get(s.key) ?? { fen: s.fen, me: o.color, own: new Set(), next: new Set(), moves: [] }
      if (s.san) spot.own.add(s.san)
      if (l.steps[s.ply + 1]) spot.next.add(l.steps[s.ply + 1]!.san)
      spots.set(s.key, spot)
    }
  }
for (const [key, spot] of spots) {
  const seen = Object.entries(counts[key] ?? {}).sort((a, b) => b[1] - a[1]), total = seen.reduce((n, [, x]) => n + x, 0)
  spot.moves = seen.map(([san, n]) => ({ m: tryMove(spot.fen, san)!, n, share: Math.round((100 * n) / total) })).filter((x) => x.n >= (spot.own.size ? MIN_GAMES : MIN_GAMES_END) && x.share >= MIN_BAD)
}
const other = [...spots.values()].flatMap((s) => s.moves.filter((x) => !s.own.has(x.m.san)).map((x) => ({ s, m: x.m })))
console.log(`${spots.size} Stellungen, ${other.length} andere Züge`)

const ev = await evalMany([...other.map((x) => x.s.fen), ...other.map((x) => x.m.after)], NODES)
/** Der gelernte Zug an dieser Stelle, wenn er auch nach dem anderen Gegnerzug möglich ist */
const learned = (s: Spot, m: Move) => [mine.get(`${s.me}|${posKey(m.after)}`), ...s.next].flatMap((san) => (san ? (tryMove(m.after, san) ?? []) : []))
const ev2 = await evalMany(other.flatMap((x) => learned(x.s, x.m).map((y) => y.after)), NODES)

const out: Record<string, Reply[]> = {}
for (const [key, s] of spots) {
  const list = s.moves.map(({ m, share }): Reply => {
    if (s.own.has(m.san)) return { san: m.san, share }
    const before = ev.get(s.fen)!, after = ev.get(m.after)!
    const normal = learned(s, m).find((y) => !y.san.endsWith('#') && cpOf(after) + cpOf(ev2.get(y.after)!) <= NORMAL)
    const reply = { san: m.san, share, before: before.mate !== null ? { cp: null, mate: before.mate } : { cp: before.cp, mate: null }, after: after.mate !== null ? { cp: null, mate: -after.mate } : { cp: -after.cp!, mate: null } }
    const best = { ...reply, pv: after.pv.slice(0, 10) }
    // Eine echte Strafe geht vor. Sonst ist der gelernte Zug leichter zu merken als ein neuer.
    if (!normal || replyKind(s.fen, best, s.me) === 'fehler' && uciOf(normal) !== after.pv[0]) return best
    return { ...reply, pv: [uciOf(normal), ...ev2.get(normal.after)!.pv].slice(0, 10), normal: true }
  }).filter((r) => (r.share >= MIN_SHARE && s.own.size) || (r.pv && replyKind(s.fen, r, s.me) === 'fehler')).slice(0, MAX_MOVES)
  if (list.length) out[key] = list
}
writeFileSync('public/data/antworten.json', JSON.stringify(out))
const all = Object.entries(out).flatMap(([k, l]) => l.filter((r) => r.pv).map((r) => ({ s: spots.get(k)!, r })))
console.log(`${all.length} Antworten, davon ${all.filter((x) => replyKind(x.s.fen, x.r, x.s.me) === 'fehler').length} auf Fehler, ${all.filter((x) => x.r.normal).length}-mal weiter wie gelernt`)
