import { OPENINGS, type LineDef, type OpeningDef } from '../data/openings'
import { Chess, posKey, START_FEN, turnOf, tryMove, type Color } from './chess'
import type { LineState, OpeningMode, OpeningState, SrsCard, UserLine } from './db'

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

/** Viele Seiten brauchen alle Varianten auf einmal. Jeden Zug nur einmal zu rechnen, spart dort beim Öffnen fast die ganze Wartezeit. */
const known = new Map<string, { san: string; uci: string; after: string }>()
function playedOnce(fen: string, san: string): { san: string; uci: string; after: string } | null {
  const k = `${fen}|${san}`
  const old = known.get(k)
  if (old) return old
  const m = tryMove(fen, san)
  if (!m) return null
  if (known.size > 20_000) known.clear()
  const x = { san: m.san, uci: m.from + m.to + (m.promotion ?? ''), after: m.after }
  known.set(k, x)
  return x
}

export function buildSteps(moves: { san: string; why?: string }[], color: Color): Step[] {
  const steps: Step[] = []
  let fen = START_FEN
  for (const { san, why } of moves) {
    const m = playedOnce(fen, san)
    if (!m) throw new Error(`Unerlaubter Zug ${san} nach ${steps.map((s) => s.san).join(' ')}`)
    steps.push({ san: m.san, uci: m.uci, fenBefore: fen, fenAfter: m.after, key: posKey(fen), mine: turnOf(fen) === color, why: why ?? '' })
    fen = m.after
  }
  return steps
}

const whyKey = (s: Step) => `${s.key}|${s.san}`

/** Erklärungen gelten je Stellung und Zug; fehlende werden aus anderen Varianten derselben Eröffnung übernommen. */
function shareWhy(lines: Line[], more: Step[]) {
  const map = new Map<string, string>()
  for (const s of [...lines.flatMap((l) => l.steps), ...more]) if (s.why && !map.has(whyKey(s))) map.set(whyKey(s), s.why)
  for (const l of lines) for (const s of l.steps) if (!s.why) s.why = map.get(whyKey(s)) ?? ''
}

export function openingLines(o: OpeningDef, user: UserLine[] = []): Line[] {
  const mine = new Map(user.filter((u) => u.openingId === o.id).map((u) => [u.id, u]))
  const changed = new Set(mine.keys())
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
  // Auch aus entfernten und geänderten Varianten: Oft stehen die Erklärungen nur in der ersten.
  shareWhy(lines, o.lines.filter((l) => changed.has(l.id)).flatMap((l) => buildSteps(parseMoves(l.moves), o.color)))
  return lines
}

/** Karte = Stellung + erwarteter Zug. Zugumstellungen fallen zusammen, 1. e4 und 1. d4 bleiben getrennt. */
export const cardId = (color: Color, key: string, san: string) => `op:${color}:${key}:${san}`

export interface DrillItem { id: string; openingId: string; openingName: string; color: Color; key: string; fen: string; san: string; why: string; before: string[]; lineName: string; /** so geht es danach weiter, beginnt mit dem gesuchten Zug (nur beim Bestrafen) */ line?: string[] }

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

/** Was der Nutzer mit dieser Eröffnung vorhat. Ohne Auswahl: die Start-Eröffnungen und alles, was schon begonnen wurde. */
export function openingMode(o: OpeningDef, state: OpeningState | undefined, started: boolean): OpeningMode {
  return state?.mode ?? ((state?.unlocked ?? (o.group === 'start' || started)) ? 'lernen' : 'aus')
}

/** bekannt = laut Nutzer schon gekonnt, in der App aber noch nicht geübt */
export interface LineProgress { line: Line; state: 'gesperrt' | 'neu' | 'bekannt' | 'gelernt' | 'sicher'; solid: number; total: number }
/** Kann abgefragt werden */
export const isKnown = (l: LineProgress) => l.state !== 'neu' && l.state !== 'gesperrt'

/**
 * Erste Variante ist offen; die nächste öffnet sich, wenn die davor gelernt ist (oder von Hand freigeschaltet wurde).
 * „Sicher“ = mindestens 80 % ihrer Stellungen sitzen laut Wiederholungsplan.
 */
export function progress(lines: Line[], states: Map<string, LineState>, cards: Map<string, SrsCard>, solid: (c: SrsCard) => boolean, allKnown = false): LineProgress[] {
  let open = true
  return lines.map((line) => {
    const st = states.get(line.id)
    const ids = [...new Set(line.steps.filter((s) => s.mine).map((s) => cardId(line.color, s.key, s.san)))]
    const n = ids.filter((id) => cards.has(id) && solid(cards.get(id)!)).length
    const learned = !!st?.learnedAt
    const known = learned || allKnown || !!st?.knownAt
    const unlocked = open || !!st?.unlocked || line.custom || learned
    if (!line.custom) open = known
    return { line, state: known ? (n >= ids.length * 0.8 ? 'sicher' : learned ? 'gelernt' : 'bekannt') : unlocked ? 'neu' : 'gesperrt', solid: n, total: ids.length }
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
