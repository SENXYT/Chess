import { posKey, tryMove, type Color, type Move } from './chess'
import type { GameRow, PlyEval } from './db'
import { explainGood } from './explain'
import { forColor, scoreOf, winPercent } from './eval'
import { buildSteps, type Line } from './repertoire'

/** Theorie = alle Züge aus den benannten Varianten der Lichess-Liste und aus den Eröffnungen der App. */
export interface Theory {
  /** Züge in dieser Stellung, häufigste zuerst */
  moves: (key: string) => string[]
  /** der übliche Zug, wenn mehrere benannte Varianten so weitergehen */
  main: (key: string) => string | undefined
  /** Züge der App-Eröffnungen für diese Farbe, mit Erklärung */
  taught: (color: Color, key: string) => { san: string; why: string; mine: boolean; openingId: string }[]
}

/** Hier hat der Nutzer die bekannte Theorie verlassen. */
export interface TheorySlip {
  /** Index des eigenen Zuges */
  ply: number
  /** üblicher Zug an dieser Stelle */
  san: string
  why: string
  /** Theorie ab der Stellung vor dem Zug, beginnt mit `san` */
  line: string[]
  /** Hatte er genau das schon gelernt? */
  learned: boolean
  /** Der eigene Zug hat die Stellung spürbar verschlechtert (sonst nur ein anderer Weg) */
  worse: boolean
}
export type TheoryResult = { slip: TheorySlip | null; /** erster Zug außerhalb der Theorie, egal von wem; null = nie verlassen */ end: number | null }

type Book = Record<string, string>
let book: Promise<Book> | null = null
export function loadBook(): Promise<Book> {
  if (!book) {
    book = fetch(new URL('data/theorie.json', document.baseURI)).then((r) => {
      if (!r.ok) throw new Error('Theorie fehlt')
      return r.json() as Promise<Book>
    })
    book.catch(() => (book = null))
  }
  return book
}

export function makeTheory(raw: Book, lines: Line[]): Theory {
  const taught = new Map<string, { san: string; why: string; mine: boolean; openingId: string }[]>()
  for (const l of lines)
    for (const s of l.steps) {
      const k = `${l.color}|${s.key}`, list = taught.get(k) ?? []
      if (!list.some((x) => x.san === s.san)) list.push({ san: s.san, why: s.why, mine: s.mine, openingId: l.openingId })
      taught.set(k, list)
    }
  const of = (color: Color, key: string) => taught.get(`${color}|${key}`) ?? []
  return {
    taught: of,
    main: (key) => {
      const [san, n] = raw[key]?.split(',')[0]!.split(' ') ?? []
      return Number(n) >= 3 ? san : undefined
    },
    moves: (key) => [...new Set([...(raw[key]?.split(',').map((x) => x.split(' ')[0]!) ?? []), ...of('w', key).map((x) => x.san), ...of('b', key).map((x) => x.san)])],
  }
}

/** Ab so viel verlorener Gewinnchance ist der eigene Zug nicht nur anders, sondern schlechter. */
const WORSE = 5
/** So viel darf ein vorgeschlagener Zug höchstens schlechter sein als der beste */
const GOOD = 3
/** So weit geht es nach dem Theoriezug noch weiter: kurz genug, um es sich zu merken */
const AHEAD = 6

/**
 * Der Zug, den man sich merken soll: zuerst der aus den App-Eröffnungen (von Stockfish geprüft), sonst der häufigste, den Stockfish hier auch gut findet.
 * In der Liste stehen auch Fallen und schwache Züge. Gibt es keinen guten Zug, wird keiner vorgeschlagen.
 */
function pick(t: Theory, m: Move, e: PlyEval | undefined, not: string): string | undefined {
  const all = t.moves(posKey(m.before)).filter((x) => x !== not)
  const own = t.taught(m.color, posKey(m.before)).filter((x) => x.mine && x.san !== not).map((x) => x.san)
  const best = e?.best ? tryMove(m.before, e.best)?.san : undefined
  const win = (x: { cp: number | null; mate: number | null }) => winPercent(forColor(scoreOf(x), m.color))
  const good = new Set([best, ...(e?.alts ?? []).filter((x) => win(e!) - win(x) < GOOD).map((x) => tryMove(m.before, x.move)?.san)])
  return own.find((x) => x === best) ?? own[0] ?? all.find((x) => good.has(x))
}

/** Erklärung aus den App-Eröffnungen, sonst aus prüfbaren Fakten zur Stellung */
function whyOf(t: Theory, me: Color, fen: string, line: string[]): string {
  return t.taught(me, posKey(fen)).find((x) => x.san === line[0])?.why || explainGood(fen, line, null, me)[0] || ''
}

export function theoryOf(g: Pick<GameRow, 'myColor' | 'evals' | 'startFen' | 'report'>, moves: Move[], t: Theory): TheoryResult {
  if (g.startFen) return { slip: null, end: null }
  const loss = (i: number) => {
    const m = moves[i]!, a = g.evals[i], b = g.evals[i + 1]
    return a && b ? winPercent(forColor(scoreOf(a), m.color)) - winPercent(forColor(scoreOf(b), m.color)) : 0
  }
  const slip = (i: number, san: string, learned: boolean): TheorySlip => {
    const m = moves[i]!
    const line = [san]
    let fen = tryMove(m.before, san)!.after
    while (line.length <= AHEAD) {
      const key = posKey(fen)
      const next = t.taught(g.myColor, key)[0]?.san ?? t.main(key)
      const x = next && tryMove(fen, next)
      if (!x) break
      line.push(x.san)
      fen = x.after
    }
    // Mit dem eigenen Zug aufhören: Den soll man sich merken
    if (line.length % 2 === 0) line.pop()
    return { ply: i, san, why: whyOf(t, g.myColor, m.before, line), line, learned, worse: loss(i) >= WORSE }
  }
  const known = g.report?.leftBookAt ?? null
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]!, mine = m.color === g.myColor
    if (known === i) {
      const san = pick(t, m, g.evals[i], m.san)
      const want = g.report!.bookExpected
      const s = san && want.includes(san) ? san : want.find((x) => tryMove(m.before, x))
      if (s) return { slip: slip(i, s, true), end: i }
    }
    const here = t.moves(posKey(m.before))
    if (!here.length) return { slip: null, end: i }
    if (here.includes(m.san) && !(mine && loss(i) >= WORSE)) continue
    const san = mine ? pick(t, m, g.evals[i], m.san) : undefined
    return { slip: san ? slip(i, san, false) : null, end: i }
  }
  return { slip: null, end: null }
}

/** Zum Üben: die Züge der Partie bis zu dieser Stelle, dann die Theorie. */
export function theoryLine(moves: Move[], slip: TheorySlip, color: Color, t: Theory, name: string): Line {
  const steps = buildSteps([...moves.slice(0, slip.ply).map((m) => ({ san: m.san })), ...slip.line.map((san) => ({ san }))], color)
  steps.forEach((s, i) => { s.why = whyOf(t, color, s.fenBefore, steps.slice(i).map((x) => x.san)) })
  return { id: 'theorie', openingId: '', color, name, section: 'eigene', when: '', gambit: true, custom: true, steps }
}

/** Abweichungen aus mehreren Partien (neueste zuerst): gleiche Stellung und gleicher Zug zählen zusammen, die häufigsten zuerst. */
export function theorySlips<G extends Pick<GameRow, 'myColor' | 'evals' | 'startFen' | 'report'>>(games: { g: G; moves: Move[] }[], t: Theory): { g: G; slip: TheorySlip; move: Move; times: number }[] {
  const out = new Map<string, { g: G; slip: TheorySlip; move: Move; times: number }>()
  for (const { g, moves } of games) {
    const { slip } = theoryOf(g, moves, t)
    // Wo der eigene Zug genauso gut war, gibt es nichts zu verbessern
    if (!slip || !(slip.worse || slip.learned)) continue
    const move = moves[slip.ply]!, k = `${posKey(move.before)}|${move.san}`, old = out.get(k)
    if (old) old.times++
    else out.set(k, { g, slip, move, times: 1 })
  }
  return [...out.values()].sort((a, b) => b.times - a.times)
}
