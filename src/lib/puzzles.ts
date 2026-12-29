import { LADDER, mainTheme, THEMES } from '../data/themes'
import { tryMove, uciOf, type Move } from './chess'
import { db, type Attempt, type AttemptMode, type Puzzle, type TrainerDb } from './db'
import { currentRating, scoreFor, updateRating } from './rating'
import { answerCard, ensureCard } from './srs'
import { logTime } from './days'
import { byTime } from './time'

/** Dateiformat: [id, fen, züge, wertung, motive, eröffnungen] */
export type PackedPuzzle = [string, string, string, number, string, string]
export interface Manifest {
  count: number
  buckets: { min: number; file: string; count: number; themes: Record<string, number>; openings: Record<string, number> }[]
}

export const unpack = (p: PackedPuzzle): Puzzle => ({
  id: p[0], fen: p[1], moves: p[2].split(' '), rating: p[3], themes: p[4].split(' ').filter(Boolean), openings: p[5].split(' ').filter(Boolean),
})

let manifest: Promise<Manifest> | null = null
const files = new Map<string, Promise<Puzzle[]>>()

async function fetchJson<T>(path: string): Promise<T> {
  const res = await fetch(new URL(`puzzles/${path}`, document.baseURI))
  if (!res.ok) throw new Error(`Aufgabendatei ${path} fehlt (HTTP ${res.status})`)
  return (await res.json()) as T
}
/** Fehlgeschlagene Ladeversuche nicht merken, damit es online wieder klappt. */
function remember<T>(p: Promise<T>, forget: () => void): Promise<T> {
  p.catch(forget)
  return p
}
export function loadManifest(): Promise<Manifest> {
  return (manifest ??= remember(fetchJson<Manifest>('manifest.json'), () => (manifest = null)))
}
export function loadBucket(file: string): Promise<Puzzle[]> {
  let p = files.get(file)
  if (!p) {
    p = remember(fetchJson<PackedPuzzle[]>(file).then((l) => l.map(unpack)), () => files.delete(file))
    files.set(file, p)
  }
  return p
}

export interface Query {
  rating: number
  count: number
  themes?: string[]
  openings?: string[]
  /** Schon Gezeigtes, das Neueste zuletzt. Kommt nicht wieder; dem Trick der letzten geht die Auswahl aus dem Weg. */
  exclude?: Set<string>
}

/** So viele Aufgaben lang soll derselbe Trick nicht noch einmal kommen */
const APART = 30
/** Aufgaben mit gleichem Motiv, gleicher Figur und gleichem Zielfeld fühlen sich wie dieselbe an, etwa Dame nach h7 matt. Schwarz zählt gespiegelt. */
export function trickOf(p: Puzzle): string {
  const [board, turn] = p.fen.split(' ')
  const m = p.moves[1]!
  const row = board!.split('/')[8 - Number(m[1])]!.replace(/\d/g, (n) => ' '.repeat(Number(n)))
  const piece = row[m.charCodeAt(0) - 97]!.toLowerCase()
  // Zuerst zieht der Gegner: Ist er Weiß, löst man mit Schwarz.
  return `${mainTheme(p.themes)?.key} ${piece}${m[2]}${turn === 'w' ? 9 - Number(m[3]) : m[3]}`
}

/** Wählt zufällig aus passenden Aufgaben; je näher an der Zielwertung, desto wahrscheinlicher. Jeder Trick aus `shown` und der Auswahl kommt nur dann noch einmal, wenn es sonst nicht reicht. */
export function pick(pool: Puzzle[], q: Query, random = Math.random, shown: string[] = []): Puzzle[] {
  const scored = pool
    .filter((p) => matches(p, q))
    .map((p) => ({ p, k: random() ** (1 / Math.exp(-(((p.rating - q.rating) / 120) ** 2) / 2 - 1e-9)) }))
  const used = new Set(shown)
  const out: Puzzle[] = []
  const same: Puzzle[] = []
  // Nicht beliebig weit suchen, sonst passt die Schwierigkeit nicht mehr
  for (const { p } of scored.sort((a, b) => b.k - a.k).slice(0, q.count * 40)) {
    if (out.length >= q.count) break
    const t = trickOf(p)
    if (used.has(t)) same.push(p)
    else {
      used.add(t)
      out.push(p)
    }
  }
  return [...out, ...same].slice(0, q.count)
}
export function matches(p: Puzzle, q: Pick<Query, 'themes' | 'openings' | 'exclude'>): boolean {
  if (q.exclude?.has(p.id)) return false
  if (q.themes && !q.themes.some((t) => p.themes.includes(t))) return false
  if (q.openings && !q.openings.some((o) => p.openings.some((x) => x === o || x.startsWith(o + '_')))) return false
  return true
}

export async function findPuzzles(q: Query): Promise<Puzzle[]> {
  const m = await loadManifest()
  const dist = (min: number) => Math.abs(min + 50 - q.rating)
  const buckets = [...m.buckets]
    .filter((b) => !q.themes || q.themes.some((t) => b.themes[t]))
    .filter((b) => !q.openings || q.openings.some((o) => Object.keys(b.openings).some((x) => x === o || x.startsWith(o + '_'))))
    .sort((a, b) => dist(a.min) - dist(b.min))
  const pool: Puzzle[] = []
  const last = new Set([...(q.exclude ?? [])].slice(-APART))
  const shown: string[] = []
  let used = 0
  let failed: unknown = null
  for (const b of buckets) {
    try {
      const all = await loadBucket(b.file)
      pool.push(...all.filter((p) => matches(p, q)))
      shown.push(...all.filter((p) => last.has(p.id)).map(trickOf))
      used++
    } catch (e) {
      failed = e // offline und nicht gespeichert: mit den vorhandenen Dateien weitermachen
      continue
    }
    if (used >= 2 && pool.length >= q.count * 4) break
  }
  if (!pool.length && failed) throw new Error('Diese Aufgaben sind noch nicht auf dem Gerät gespeichert. Verbinde dich einmal mit dem Internet.')
  return pick(pool, q, Math.random, shown)
}

/** Kürzlich gesehene Aufgaben nicht sofort wieder zeigen. Die neuesten stehen am Ende. */
export async function recentIds(d: TrainerDb = db, n = 1500): Promise<Set<string>> {
  // Eigene Fehler (`mi:`) sind keine Taktikaufgaben
  const rows = await d.attempts.orderBy('at').reverse().filter((a) => !a.puzzleId.startsWith('mi:')).limit(n).toArray()
  return new Set([...new Set(rows.map((r) => r.puzzleId))].reverse())
}

export interface ThemeStat { key: string; tries: number; hits: number; rate: number }

/** Trefferquote pro Motiv aus den letzten Versuchen (ohne Hilfen gelöst = Treffer). */
export function themeStats(attempts: Attempt[], perTheme = 40): Map<string, ThemeStat> {
  const out = new Map<string, ThemeStat>()
  const sorted = byTime(attempts)
  for (const t of THEMES) {
    const rows = sorted.filter((a) => a.themes.includes(t.key) && a.mode !== 'timed' && a.mode !== 'review' && a.mode !== 'hanging').slice(-perTheme)
    const hits = rows.filter((r) => r.correct && r.hints === 0).length
    out.set(t.key, { key: t.key, tries: rows.length, hits, rate: rows.length ? hits / rows.length : 0 })
  }
  return out
}

/** Aktuelle Stufe der Lernreihenfolge: das erste Motiv, das noch nicht sicher sitzt. */
export function ladderStage(stats: Map<string, ThemeStat>): number {
  const i = LADDER.findIndex((t) => {
    const s = stats.get(t.key)
    return !s || s.tries < 15 || s.rate < 0.75
  })
  return i < 0 ? LADDER.length : i
}

/** Gemischtes Training: die Hälfte zum aktuellen Motiv der Lernreihenfolge, der Rest quer durch alles. */
export async function mixedSet(rating: number, count: number): Promise<Puzzle[]> {
  const stats = themeStats(await db.attempts.toArray())
  const exclude = await recentIds()
  const stage = ladderStage(stats)
  const focus = stage < LADDER.length ? [LADDER[stage]!.key] : undefined
  const a = await findPuzzles({ rating, count: Math.ceil(count / 2), themes: focus, exclude })
  a.forEach((p) => exclude.add(p.id))
  const b = await findPuzzles({ rating, count: count - a.length, exclude })
  return shuffle([...a, ...b])
}

export function shuffle<T>(xs: T[], random = Math.random): T[] {
  const a = [...xs]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[a[i], a[j]] = [a[j]!, a[i]!]
  }
  return a
}

/** Richtig ist der Lösungszug oder jeder Zug, der sofort mattsetzt. */
export function isSolution(p: Puzzle, index: number, m: Move): boolean {
  return uciOf(m) === p.moves[index] || m.san.endsWith('#')
}

/** Stellung nach dem automatischen ersten Zug des Gegners. */
export function puzzleStart(p: Puzzle): Move {
  const m = tryMove(p.fen, p.moves[0]!)
  if (!m) throw new Error(`Aufgabe ${p.id} ist beschädigt`)
  return m
}

const RATED: AttemptMode[] = ['mixed', 'theme', 'weakness', 'opening']

export async function recordAttempt(p: Puzzle, r: { correct: boolean; hints: number; ms: number; mode: AttemptMode; at?: number }, d: TrainerDb = db): Promise<{ before: number; after: number }> {
  const at = r.at ?? Date.now()
  const me = await currentRating(500, d)
  let after = me
  await d.attempts.add({ at, puzzleId: p.id, rating: p.rating, themes: p.themes, correct: r.correct, hints: r.hints, ms: r.ms, mode: r.mode })
  if (RATED.includes(r.mode)) {
    after = updateRating(me, p.rating, scoreFor(r.correct, r.hints))
    await d.ratings.add({ at, ...after })
  }
  const clean = r.correct && r.hints < 2
  const id = `pz:${p.id}`
  if (r.mode === 'review') await answerCard(id, !clean ? 'again' : r.hints ? 'hard' : 'good', at, d)
  else if (!clean && r.mode !== 'placement') await ensureCard(id, 'puzzle', { puzzle: p }, 'again', at, d)
  await logTime(r.ms, at, d)
  return { before: me.rating, after: after.rating }
}

export const themeLabel = (p: Puzzle) => mainTheme(p.themes)?.name ?? 'Taktik'

/** Gleicher Name wie in vite.config.ts: der Service Worker liest daraus. */
const CACHE = 'aufgaben-v1'
/** Speichert Aufgabendateien rund um die Wertung für den Flugmodus. Ohne `rating` alle. */
export async function prefetchPuzzles(rating?: number, spread = 350): Promise<{ stored: number; total: number }> {
  const m = await loadManifest()
  const want = rating === undefined ? m.buckets : m.buckets.filter((b) => Math.abs(b.min + 50 - rating) <= spread)
  if (typeof caches === 'undefined') return { stored: 0, total: want.length }
  const cache = await caches.open(CACHE)
  let stored = 0
  for (const b of want) {
    const url = new URL(`puzzles/${b.file}`, document.baseURI).href
    if (await cache.match(url)) stored++
    else {
      const res = await fetch(url)
      if (res.ok) {
        await cache.put(url, res)
        stored++
      }
    }
  }
  return { stored, total: want.length }
}
export async function storedPuzzles(): Promise<{ stored: number; total: number; count: number }> {
  const m = await loadManifest()
  const cache = typeof caches === 'undefined' ? null : await caches.open(CACHE)
  let stored = 0
  for (const b of m.buckets) if (await cache?.match(new URL(`puzzles/${b.file}`, document.baseURI).href)) stored++
  return { stored, total: m.buckets.length, count: m.count }
}

/** Übungen ohne Aufgabenlösung (hängende Figuren finden): zählt für die Statistik, nicht für die Wertung. */
export async function recordHanging(p: Puzzle, correct: boolean, ms: number, at = Date.now()): Promise<void> {
  await db.attempts.add({ at, puzzleId: p.id, rating: p.rating, themes: ['hangingPiece'], correct, hints: 0, ms, mode: 'hanging' })
  await logTime(ms, at)
}
