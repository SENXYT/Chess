import { OPENINGS, type LineDef, type OpeningDef } from '../data/openings'
import { Chess, posKey, START_FEN, turnOf, tryMove, type Color } from './chess'
import type { LineState, OpeningState, SrsCard, UserLine } from './db'

export interface Step {
  san: string
  uci: string
  fenBefore: string
  fenAfter: string
  key: string
  mine: boolean
  why: string
}

export interface Line {
  id: string
  openingId: string
  color: Color
  name: string
  section: LineDef['section'] | 'eigene'
  when: string
  steps: Step[]
  gambit: boolean
  custom: boolean
}

/** „e4 {warum} e5 Nf3 {warum}“ → Züge mit Erklärungen */
export function parseMoves(text: string): { san: string; why?: string }[] {
  const out: { san: string; why?: string }[] = []
  for (const m of text.matchAll(/\{([^}]*)\}|([^\s{}]+)/g)) {
    if (m[1] !== undefined) {
      const last = out[out.length - 1]
      if (last) last.why = m[1].replace(/\s+/g, ' ').trim()
    } else out.push({ san: m[2]! })
  }
  return out
}

export function buildSteps(moves: { san: string; why?: string }[], color: Color): Step[] {
  const steps: Step[] = []
  let fen = START_FEN
  for (const { san, why } of moves) {
    const m = tryMove(fen, san)
    if (!m) throw new Error(`Unerlaubter Zug ${san} nach ${steps.map((s) => s.san).join(' ')}`)
    steps.push({ san: m.san, uci: m.from + m.to + (m.promotion ?? ''), fenBefore: fen, fenAfter: m.after, key: posKey(fen), mine: m.color === color, why: why ?? '' })
    fen = m.after
  }
  return steps
}

const whyKey = (s: Step) => `${s.key}|${s.san}`

/** Erklärungen gelten je Stellung und Zug; fehlende werden aus anderen Varianten derselben Eröffnung übernommen. */
function shareWhy(lines: Line[]) {
  const map = new Map<string, string>()
  for (const l of lines) for (const s of l.steps) if (s.why && !map.has(whyKey(s))) map.set(whyKey(s), s.why)
  for (const l of lines) for (const s of l.steps) if (!s.why) s.why = map.get(whyKey(s)) ?? ''
}

export function openingLines(o: OpeningDef, user: UserLine[] = []): Line[] {
  const mine = new Map(user.filter((u) => u.openingId === o.id).map((u) => [u.id, u]))
  const lines: Line[] = []
  for (const l of o.lines) {
    const u = mine.get(l.id)
    mine.delete(l.id)
    if (u?.hidden) continue
    lines.push({
      id: l.id, openingId: o.id, color: o.color, name: u?.name ?? l.name, section: l.section, when: l.when, gambit: !!l.gambit, custom: !!u,
      steps: buildSteps(u ? u.moves : parseMoves(l.moves), o.color),
    })
  }
  for (const u of mine.values())
    if (!u.hidden && !u.override) lines.push({ id: u.id, openingId: o.id, color: o.color, name: u.name, section: 'eigene', when: 'Deine eigene Variante.', gambit: true, custom: true, steps: buildSteps(u.moves, o.color) })
  shareWhy(lines)
  return lines
}

/** Karte = Stellung + erwarteter Zug. Zugumstellungen fallen zusammen, 1. e4 und 1. d4 bleiben getrennt. */
export const cardId = (color: Color, key: string, san: string) => `op:${color}:${key}:${san}`

export interface DrillItem { id: string; openingId: string; openingName: string; color: Color; key: string; fen: string; san: string; why: string; before: string[]; lineName: string }

export function drillItems(lines: Line[], name: (id: string) => string): Map<string, DrillItem> {
  const out = new Map<string, DrillItem>()
  for (const l of lines)
    l.steps.forEach((s, i) => {
      if (!s.mine) return
      const id = cardId(l.color, s.key, s.san)
      if (!out.has(id)) out.set(id, { id, openingId: l.openingId, openingName: name(l.openingId), color: l.color, key: s.key, fen: s.fenBefore, san: s.san, why: s.why, before: l.steps.slice(0, i).map((x) => x.san), lineName: l.name })
    })
  return out
}

/** Alle Repertoirezüge je Stellung und Farbe – für Zugumstellungen und den Partievergleich. */
export function positionBook(lines: Line[]): Map<string, { san: string; openingId: string; lineId: string; mine: boolean }[]> {
  const book = new Map<string, { san: string; openingId: string; lineId: string; mine: boolean }[]>()
  for (const l of lines)
    for (const s of l.steps) {
      const k = `${l.color}|${s.key}`
      const list = book.get(k) ?? []
      if (!list.some((x) => x.san === s.san && x.openingId === l.openingId)) list.push({ san: s.san, openingId: l.openingId, lineId: l.id, mine: s.mine })
      book.set(k, list)
    }
  return book
}

export const DEFAULT_UNLOCKED = new Set(['schottisch', 'london', 'caro-kann', 'damengambit_abgelehnt', 'italienisch', 'koenigsindisch'])

export function isOpeningUnlocked(o: OpeningDef, states: Map<string, OpeningState>): boolean {
  return states.get(o.id)?.unlocked ?? DEFAULT_UNLOCKED.has(o.id)
}

export interface LineProgress { line: Line; state: 'gesperrt' | 'neu' | 'gelernt' | 'sicher'; solid: number; total: number }

/**
 * Erste Variante ist offen; die nächste öffnet sich, wenn die davor gelernt ist (oder von Hand freigeschaltet wurde).
 * „Sicher“ = mindestens 80 % ihrer Stellungen sitzen laut Wiederholungsplan.
 */
export function progress(lines: Line[], states: Map<string, LineState>, cards: Map<string, SrsCard>, solid: (c: SrsCard) => boolean): LineProgress[] {
  let open = true
  return lines.map((line) => {
    const st = states.get(line.id)
    const ids = [...new Set(line.steps.filter((s) => s.mine).map((s) => cardId(line.color, s.key, s.san)))]
    const n = ids.filter((id) => cards.has(id) && solid(cards.get(id)!)).length
    const learned = !!st?.learnedAt
    const unlocked = open || !!st?.unlocked || line.custom || learned
    if (!line.custom) open = learned
    return { line, state: learned ? (n >= ids.length * 0.8 ? 'sicher' : 'gelernt') : unlocked ? 'neu' : 'gesperrt', solid: n, total: ids.length }
  })
}

export const START_FOUR = ['schottisch', 'london', 'caro-kann', 'damengambit_abgelehnt']

/** Neue Eröffnungen erst vorschlagen, wenn in allen vier Start-Eröffnungen die Kernvarianten sicher sitzen. */
export function readyForMore(byOpening: Map<string, LineProgress[]>): boolean {
  return START_FOUR.every((id) => {
    const p = (byOpening.get(id) ?? []).filter((x) => x.line.section === 'haupt')
    return p.length > 0 && p.every((x) => x.state === 'sicher')
  })
}

export function linesToPgn(name: string, lines: Line[]): string {
  return lines
    .map((l) => {
      const c = new Chess()
      c.setHeader('Event', `${name}: ${l.name}`)
      c.setHeader('Site', 'Schach-Trainer')
      c.setHeader('White', l.color === 'w' ? 'Repertoire' : 'Gegner')
      c.setHeader('Black', l.color === 'b' ? 'Repertoire' : 'Gegner')
      for (const s of l.steps) {
        c.move(s.san)
        if (s.why) c.setComment(s.why)
      }
      return c.pgn()
    })
    .join('\n\n')
}

/** Trennt eine PGN-Datei in einzelne Partien. */
export function splitPgn(text: string): string[] {
  const t = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim()
  if (!t) return []
  if (!t.startsWith('[')) return [t]
  const out: string[] = []
  let cur: string[] = []
  let inMoves = false
  for (const line of t.split('\n')) {
    const tag = /^\[\w+\s+"/.test(line)
    if (tag && inMoves) {
      out.push(cur.join('\n'))
      cur = []
      inMoves = false
    } else if (!tag && line.trim()) inMoves = true
    cur.push(line)
  }
  if (cur.some((l) => l.trim())) out.push(cur.join('\n'))
  return out.map((g) => g.trim())
}

/** Hauptzüge und Kommentare; Nebenvarianten in Klammern werden zu eigenen Varianten. */
export function pgnToLines(text: string): { name: string; moves: { san: string; why?: string }[] }[] {
  const out: { name: string; moves: { san: string; why?: string }[] }[] = []
  for (const game of splitPgn(text)) {
    const event = /\[Event\s+"([^"]*)"\]/.exec(game)?.[1]
    const body = game.replace(/^\[.*\]\s*$/gm, '')
    const tokens = body.match(/\{[^}]*\}|\(|\)|[^\s(){}]+/g) ?? []
    const stack: { san: string; why?: string }[][] = []
    let cur: { san: string; why?: string }[] = []
    const base = event && event !== '?' ? event : 'Eigene Variante'
    const flush = () => {
      if (cur.length) out.push({ name: out.length && base === out[0]!.name ? `${base} (${out.length + 1})` : base, moves: cur })
    }
    for (const t of tokens) {
      if (t === '(') {
        stack.push(cur)
        cur = cur.slice(0, -1).map((x) => ({ ...x }))
      } else if (t === ')') {
        flush()
        cur = stack.pop() ?? []
      } else if (t.startsWith('{')) {
        const why = t.slice(1, -1).replace(/\[%[^\]]*\]/g, '').replace(/\s+/g, ' ').trim()
        const last = cur[cur.length - 1]
        if (last && why) last.why = why
      } else {
        const san = t.replace(/^\d+\.+/, '').replace(/[!?]+$/, '')
        if (!san || /^\$\d+$/.test(san) || /^(1-0|0-1|1\/2-1\/2|\*)$/.test(san)) continue
        cur = [...cur, { san }]
      }
    }
    flush()
  }
  for (const l of out) {
    try {
      l.moves = buildSteps(l.moves, 'w').map((s) => ({ san: s.san, ...(s.why ? { why: s.why } : {}) }))
    } catch (e) {
      throw new Error(`${l.name}: ${(e as Error).message}`)
    }
  }
  return out
}

export const allOpenings = OPENINGS
export { turnOf }
