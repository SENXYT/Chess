import { Chess, PIECE, tryMove, type Move } from './chess'
import { engine, type EngineLine, type UciEngine } from './engine'
import { winPercent } from './eval'

export interface Level { elo: number; name: string; note: string }
/** Bis 1200 spielt das eigene Verfahren mit menschlichen Fehlern, darüber Stockfishs UCI_Elo (Untergrenze 1320). */
export const LEVELS: Level[] = [
  { elo: 300, name: 'Einsteiger', note: 'übersieht viel' },
  { elo: 500, name: 'Anfänger', note: 'macht noch viele Fehler' },
  { elo: 700, name: 'Hobbyspieler', note: 'stellt noch Figuren ein' },
  { elo: 900, name: 'Fortgeschritten', note: 'sieht einfache Taktik' },
  { elo: 1100, name: 'Geübt', note: 'macht selten grobe Fehler' },
  { elo: 1350, name: 'Vereinsspieler', note: 'spielt solide' },
  { elo: 1700, name: 'Stark', note: 'bestraft fast alles' },
  { elo: 2200, name: 'Sehr stark', note: 'Meisterniveau' },
  { elo: 3200, name: 'Stockfish', note: 'volle Stärke' },
]
export const levelName = (elo: number) => LEVELS.find((l) => l.elo === elo)?.name ?? `Stufe ${elo}`

interface Params {
  /** Streuung: je höher, desto eher ein schlechterer Zug (in Prozentpunkten Gewinnchance) */
  temp: number
  /** Wahrscheinlichkeit, die Folgen eines Zuges überhaupt zu sehen */
  see: number
  /** … wenn die Strafe ein direktes Schlagen ist */
  seeDirect: number
  /** Wahrscheinlichkeit, eine starke eigene Gelegenheit zu übersehen */
  miss: number
  /** Wahrscheinlichkeit, ein Matt in einem Zug zu sehen (Spieler unter 700 finden es in echten Partien in gut der Hälfte der Fälle) */
  mate: number
}
const TABLE: [number, Params][] = [
  [300, { temp: 9, see: 0.25, seeDirect: 0.62, miss: 0.55, mate: 0.45 }],
  [500, { temp: 6.5, see: 0.42, seeDirect: 0.78, miss: 0.4, mate: 0.55 }],
  [700, { temp: 5, see: 0.58, seeDirect: 0.87, miss: 0.28, mate: 0.65 }],
  [900, { temp: 4, see: 0.72, seeDirect: 0.93, miss: 0.18, mate: 0.75 }],
  [1100, { temp: 3.2, see: 0.84, seeDirect: 0.97, miss: 0.1, mate: 0.85 }],
]
export function paramsFor(elo: number): Params {
  let p = TABLE[0]![1]
  for (const [e, x] of TABLE) if (e <= elo) p = x
  return p
}

/** Was Menschen anziehend finden: schlagen, Schach geben, entwickeln, zur Mitte ziehen. */
function appeal(m: Move, ply: number, last: Move | null): number {
  let s = 0
  const rank = (sq: string) => (m.color === 'w' ? Number(sq[1]) : 9 - Number(sq[1]))
  if (m.captured) s += 0.7 + 0.12 * PIECE[m.captured].value
  if (last?.captured && m.captured && m.to === last.to) s += 1.6 // zurückschlagen
  if (m.san.includes('+')) s += 0.6
  if (m.san.startsWith('O-O')) s += 1.2
  if (ply < 20) {
    if ((m.piece === 'n' || m.piece === 'b') && rank(m.from) === 1) s += 0.9
    if (m.piece === 'p' && 'de'.includes(m.from[0]!)) s += 0.7
    if (m.piece === 'q' && ply < 8) s -= 0.4
    if (m.piece === 'k' && !m.san.startsWith('O-O')) s -= 1.5
    if (m.piece === 'r') s -= 0.6
    if (m.piece === 'p' && 'ah'.includes(m.from[0]!)) s -= 0.4
  }
  if (m.piece === 'n' && 'ah'.includes(m.to[0]!)) s -= 0.6
  if (m.piece !== 'p' && rank(m.to) < rank(m.from) && !m.captured) s -= 0.5 // Rückzüge werden oft nicht gesehen
  return s
}

/** Wählt aus den Kandidaten einen menschlich wirkenden Zug. `random` ist für Tests austauschbar. */
export function pickHuman(fen: string, lines: EngineLine[], elo: number, last: Move | null = null, random = Math.random): string {
  const p = paramsFor(elo)
  const ply = (Number(fen.split(' ')[5]) - 1) * 2
  const cands = lines
    .map((l) => ({ l, m: tryMove(fen, l.pv[0]!) }))
    .filter((c): c is { l: EngineLine; m: Move } => c.m !== null)
    // Fast jeder nimmt die Dame. Sonst wären die vier Umwandlungen vier gleich gute Züge.
    .filter((c) => !c.m.promotion || c.m.promotion === 'q' || c.m.san.endsWith('#'))
    // Ein nahes Matt ist mehr wert als ein fernes, sonst zieht er in gewonnenen Stellungen nur hin und her.
    .map((c) => ({ ...c, win: c.l.mate !== null && c.l.mate > 0 ? 100 + Math.max(0, 20 - c.l.mate) * 1.5 : winPercent(c.l) }))
  if (!cands.length) return lines[0]!.pv[0]!
  const mate = cands.find((c) => c.m.san.endsWith('#'))
  if (mate && random() < p.mate) return mate.l.pv[0]!
  const best = Math.max(...cands.map((c) => c.win))
  const second = [...cands].sort((a, b) => b.win - a.win)[1]?.win ?? best
  const recapture = (m: Move) => !!last?.captured && m.captured !== undefined && m.to === last.to
  const missed = best - second > 12 && random() < p.miss
  const scored = cands.map((c) => {
    if (missed && c.win === best && !recapture(c.m)) return { c, s: -Infinity }
    const reply = c.l.pv[1] ? tryMove(c.m.after, c.l.pv[1]) : null
    const direct = !!reply?.captured || !!reply?.san.includes('#')
    const loss = best - c.win
    const seen = random() < (direct ? p.seeDirect : p.see)
    // Nicht gesehene Folgen fühlen sich höchstens etwas schlechter an.
    const felt = seen ? loss : Math.min(loss, 4)
    return { c, s: -felt / p.temp + appeal(c.m, ply, last) }
  })
  const max = Math.max(...scored.map((x) => x.s))
  if (max === -Infinity) return cands[0]!.l.pv[0]!
  const w = scored.map((x) => Math.exp(x.s - max))
  let r = random() * w.reduce((a, b) => a + b, 0)
  for (let i = 0; i < w.length; i++) {
    r -= w[i]!
    if (r <= 0) return scored[i]!.c.l.pv[0]!
  }
  return scored[0]!.c.l.pv[0]!
}

export async function botMove(fen: string, elo: number, last: Move | null, opts: { signal?: AbortSignal; engine?: UciEngine; random?: () => number } = {}): Promise<string | null> {
  const e = opts.engine ?? engine
  if (elo >= 1320) {
    const full = elo >= 3190
    return (await e.analyse({ fen, movetime: full ? 900 : 350, elo: full ? undefined : elo, signal: opts.signal })).best
  }
  const n = new Chess(fen).moves().length
  if (!n) return null
  const res = await e.analyse({ fen, multipv: Math.min(n, 30), nodes: 60_000, signal: opts.signal })
  return res.lines.length ? pickHuman(fen, res.lines, elo, last, opts.random) : res.best
}
