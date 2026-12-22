/**
 * Baut public/puzzles aus der Lichess-Aufgabendatenbank (CC0).
 * Aufruf: npm run data:puzzles            lädt lichess_db_puzzle.csv.zst nach .cache/
 *         npm run data:puzzles -- DATEI   nutzt eine vorhandene .csv.zst oder .csv
 */
import { createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { open } from 'node:fs/promises'
import { createInterface } from 'node:readline'
import { Readable } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { createZstdDecompress } from 'node:zlib'
import { Chess } from 'chess.js'
import { accept, BUCKETS, parseRow, Selector, type Row } from './puzzle-select'

const URL_ZST = 'https://database.lichess.org/lichess_db_puzzle.csv.zst'
let file = process.argv[2]
if (!file) {
  file = '.cache/lichess_db_puzzle.csv.zst'
  if (!existsSync(file)) {
    mkdirSync('.cache', { recursive: true })
    console.log('Lade', URL_ZST)
    const res = await fetch(URL_ZST)
    if (!res.ok || !res.body) throw new Error(`Download fehlgeschlagen (HTTP ${res.status}). Ist die Domain database.lichess.org freigegeben?`)
    await pipeline(Readable.fromWeb(res.body as never), createWriteStream(file + '.part'))
    renameSync(file + '.part', file)
  }
}

/**
 * Die Datei besteht aus vielen Blöcken; vor jedem steht ein „überspringbarer“ Rahmen mit der Blocklänge (pzstd).
 * Node bricht an diesen Rahmen ab, deshalb wird jeder Block einzeln entpackt.
 */
async function* unzstd(path: string): AsyncGenerator<Buffer> {
  const f = await open(path)
  const { size } = await f.stat()
  const head = Buffer.alloc(12)
  for (let at = 0; at < size; ) {
    await f.read(head, 0, 12, at)
    const magic = head.readUInt32LE(0)
    let end = size
    if (magic >>> 4 === 0x184d2a5) {
      at += 8 + head.readUInt32LE(4)
      if (head.readUInt32LE(4) !== 4) continue
      end = at + head.readUInt32LE(8)
    }
    yield* createReadStream(path, { start: at, end: end - 1 }).pipe(createZstdDecompress())
    at = end
  }
  await f.close()
}
const input = file.endsWith('.zst') ? Readable.from(unzstd(file)) : createReadStream(file)
const sel = new Selector()
let total = 0
let ok = 0
for await (const line of createInterface({ input, crlfDelay: Infinity })) {
  total++
  const r = parseRow(line)
  if (!r || !accept(r)) continue
  ok++
  sel.add(r)
}
console.log(`${total} Zeilen gelesen, ${ok} erfüllen die Qualitätsgrenzen`)

if (ok < 30_000) throw new Error('Zu wenige Aufgaben gefunden – die vorhandenen Dateien bleiben unverändert.')

/** Jede Aufgabe muss von Anfang bis Ende regelkonform spielbar sein. */
function legal(r: Row): boolean {
  try {
    const c = new Chess(r.packed[1])
    for (const u of r.packed[2].split(' ')) c.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })
    return true
  } catch {
    return false
  }
}

const out = 'public/puzzles'
mkdirSync(out, { recursive: true })
for (const f of readdirSync(out)) if (/^r\d+\.json$|^manifest\.json$/.test(f)) rmSync(`${out}/${f}`)
const manifest: { count: number; buckets: unknown[] } = { count: 0, buckets: [] }
const res = sel.result()
for (const b of BUCKETS) {
  const rows = res.get(b)!.filter(legal)
  const name = `r${String(b).padStart(4, '0')}.json`
  writeFileSync(`${out}/${name}`, '[\n' + rows.map((r) => JSON.stringify(r.packed)).join(',\n') + '\n]\n')
  const count = (get: (r: Row) => string[]) => {
    const m: Record<string, number> = {}
    for (const r of rows) for (const t of get(r)) m[t] = (m[t] ?? 0) + 1
    return m
  }
  manifest.count += rows.length
  manifest.buckets.push({ min: b, file: name, count: rows.length, themes: count((r) => r.themes), openings: count((r) => r.openings) })
  console.log(b, rows.length)
}
writeFileSync(`${out}/manifest.json`, JSON.stringify(manifest))
console.log('Fertig:', manifest.count, 'Aufgaben')
