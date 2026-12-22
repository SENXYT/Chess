// Auswahllogik für die Lichess-Aufgaben – getrennt vom Download, damit sie testbar ist.
import { createHash } from 'node:crypto'
import { LADDER, THEMES } from '../src/data/themes'
import { OPENING_TAGS } from '../src/data/opening-tags'

export type Packed = [string, string, string, number, string, string]
export interface Row { packed: Packed; rating: number; rd: number; popularity: number; plays: number; themes: string[]; openings: string[]; hash: number }

/** PuzzleId,FEN,Moves,Rating,RatingDeviation,Popularity,NbPlays,Themes,GameUrl,OpeningTags */
export function parseRow(line: string): Row | null {
  const c = line.split(',')
  if (c.length < 9 || c[0] === 'PuzzleId') return null
  const themes = c[7]!.split(' ').filter(Boolean)
  const openings = (c[9] ?? '').split(' ').filter(Boolean)
  return {
    packed: [c[0]!, c[1]!, c[2]!, Number(c[3]), c[7]!, openings.join(' ')],
    rating: Number(c[3]), rd: Number(c[4]), popularity: Number(c[5]), plays: Number(c[6]), themes, openings,
    hash: createHash('md5').update(c[0]!).digest().readUInt32BE(0),
  }
}

export const accept = (r: Row) => r.rating >= 400 && r.rating < 2000 && r.popularity >= 85 && r.plays >= 500 && r.rd <= 90

export const BUCKETS = Array.from({ length: 16 }, (_, i) => 400 + i * 100)
/** 400–1400: 2250 je 100 Punkte, darüber 1250 → zusammen 30.000 */
export const quota = (min: number) => (min < 1400 ? 2250 : 1250)

/** Töpfe je Wertungsbereich; Motive der Lernreihenfolge bekommen dreifaches Gewicht. */
export const POTS: { key: string; weight: number }[] = [
  ...THEMES.map((t) => ({ key: t.key, weight: LADDER.includes(t) ? 3 : 1 })),
  ...Object.values(OPENING_TAGS).flat().map((k) => ({ key: '@' + k, weight: 1 })),
]
const potsOf = (r: Row) => POTS.filter((p) => (p.key[0] === '@' ? r.openings.includes(p.key.slice(1)) : r.themes.includes(p.key)))

/** Hält je Topf nur die Zeilen mit den kleinsten Prüfsummen – wiederholbar und ohne die ganze Datenbank im Speicher. */
export class Selector {
  private pots = new Map<string, Row[]>()
  private keep = 1200
  add(r: Row) {
    const b = Math.floor(r.rating / 100) * 100
    for (const p of potsOf(r)) {
      const id = `${b}/${p.key}`
      let list = this.pots.get(id)
      if (!list) this.pots.set(id, (list = []))
      list.push(r)
      if (list.length > this.keep * 2) this.pots.set(id, trim(list, this.keep))
    }
  }
  result(): Map<number, Row[]> {
    const out = new Map<number, Row[]>()
    for (const b of BUCKETS) {
      const chosen = new Map<string, Row>()
      const queues = POTS.map((p) => ({ ...p, list: trim(this.pots.get(`${b}/${p.key}`) ?? [], this.keep), i: 0 }))
      let moved = true
      while (chosen.size < quota(b) && moved) {
        moved = false
        for (const q of queues)
          for (let n = 0; n < q.weight && chosen.size < quota(b); ) {
            const r = q.list[q.i++]
            if (!r) break
            if (chosen.has(r.packed[0])) continue
            chosen.set(r.packed[0], r)
            n++
            moved = true
          }
      }
      out.set(b, [...chosen.values()].sort((x, y) => x.hash - y.hash))
    }
    return out
  }
}
const trim = (l: Row[], n: number) => [...l].sort((a, b) => a.hash - b.hash).slice(0, n)
