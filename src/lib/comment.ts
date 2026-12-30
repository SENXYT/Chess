/**
 * Was der Coach zu einem Zug sagt: beim Durchgehen einer Partie und beim Spielen gegen ihn.
 * Alles kommt aus Bewertungen und `explain.ts`/`facts.ts`, nichts ist geraten.
 */
import { tryMove, uciOf, type Color, type Move } from './chess'
import type { GameReport, GameRow, MoveClass, PlyEval, Puzzle } from './db'
import { accuracyOf, classify, describeScore, forColor, isErrorClass, moveWeight, scoreOf, winPercent, type Score } from './eval'
import { explainGood, explainMistake, givesAway } from './explain'
import { threatMoves } from './facts'
import { levelWin } from './niveau'
import { pieceOf } from './words'

const MINE: Record<MoveClass, string> = {
  brilliant: 'Das war ein brillanter Zug.', great: 'Das war der einzige gute Zug.', best: 'Das war der beste Zug.', excellent: 'Das war ein sehr guter Zug.',
  good: 'Das war ein guter Zug.', book: 'Das ist ein bekannter Eröffnungszug.', inaccuracy: 'Das war etwas ungenau.', mistake: 'Das war ein Fehler.',
  miss: 'Da hast du eine Chance verpasst.', blunder: 'Das war ein schwerer Fehler.',
}
const THEIRS: Partial<Record<MoveClass, string>> = {
  book: MINE.book, inaccuracy: 'Der Gegner war hier etwas ungenau.', mistake: 'Der Gegner hat hier einen Fehler gemacht.', miss: 'Der Gegner hat hier eine Chance verpasst.',
  blunder: 'Der Gegner hat hier einen schweren Fehler gemacht.',
}
export const verdictOf = (c: MoveClass, mine: boolean) => (mine ? MINE[c] : (THEIRS[c] ?? 'Der Gegner hat gut gespielt.'))

/** Nimmt aus einer Fehlererklärung alles heraus, was den besseren Zug verrät. `miss` = dass eine Chance verpasst wurde, steht schon da. */
export function withoutSolution(text: string[], miss = false): string[] {
  const out = text.map((t) => t.replace(/^(Hier gab es Matt in [^:]+):.*$/, '$1.').replace(/^(Der Zug lässt eine Chance liegen\.).*$/, '$1'))
  return miss ? out.filter((t) => t !== 'Der Zug lässt eine Chance liegen.') : out
}

/** Wie steht es für den Leser? Beide Angaben aus seiner Sicht. Dieser Satz steht da, wenn es keinen einzelnen klaren Grund gibt. */
export function standing(before: Score, after: Score): string {
  const w = (s: Score) => { const cp = s.mate !== null ? s.mate * 10_000 : (s.cp ?? 0); return cp >= 300 ? 4 : cp >= 80 ? 3 : cp > -80 ? 2 : cp > -300 ? 1 : 0 }
  const words = ['klar schlechter', 'etwas schlechter', 'gleich gut', 'etwas besser', 'klar besser']
  const a = w(before), b = w(after)
  // Weit im Rückstand oder Vorsprung sind die Prozente gleich, dann zählt die Bewertung selbst.
  const raw = (s: Score) => (s.mate !== null ? Math.sign(s.mate) * (100_000 - Math.abs(s.mate)) : (s.cp ?? 0))
  if (a === b) return raw(after) < raw(before) ? 'Du stehst danach etwas schlechter als vorher.' : 'Du stehst danach etwas besser als vorher.'
  return `Vorher standest du ${words[a]}, jetzt ${b === 2 ? 'steht es gleich' : `stehst du ${words[b]}`}.`.replace('standest du gleich gut', 'stand es gleich')
}

export interface GameComment {
  cls: MoveClass
  mine: boolean
  isError: boolean
  /** Einstufung als Satz */
  verdict: string
  /** Gründe: bei Fehlern, was dagegen spricht, sonst, was der Zug bringt */
  why: string[]
  /** besserer Zug mit Begründung und Fortsetzung, nur bei Fehlern und Ungenauigkeiten */
  better: { move: Move; why: string[]; pv: string[] } | null
  /** beste Antwort auf den gespielten Zug und wie es weitergeht */
  reply: Move | null
  pv: string[]
  /** eigene Gewinnchance vor und nach dem Zug */
  chance: [number, number]
}

/** Alles zu Zug `i` einer ausgewerteten Partie. */
export function gameComment(g: Pick<GameRow, 'myColor' | 'evals'> & { report: GameReport }, moves: Move[], i: number): GameComment {
  const m = moves[i]!, before = g.evals[i]!, now = g.evals[i + 1]!, me = g.myColor
  const cls = g.report.classes[i]!, mine = m.color === me
  const isError = isErrorClass(cls) || cls === 'inaccuracy'
  const best = isError && before.best ? tryMove(m.before, before.best) : null
  const own = (e: typeof now) => forColor(scoreOf(e), m.color)
  const chance = (e: typeof now) => Math.round(winPercent(forColor(scoreOf(e), me)))
  const c: [number, number] = [chance(before), chance(now)]
  const why = isError
    ? explainMistake({ fen: m.before, played: uciOf(m), bestPv: before.pv, replyPv: now.pv, before: own(before), after: own(now), me }).text
    : explainGood(m.before, [uciOf(m), ...now.pv], null, me, false, { prev: moves[i - 1], after: own(now) })
  if (isError && !why.length) why.push(standing(forColor(scoreOf(before), me), forColor(scoreOf(now), me)))
  return {
    cls, mine, isError, verdict: verdictOf(cls, mine), why,
    better: best && best.san !== m.san ? { move: best, why: explainGood(m.before, before.pv, own(before), me, false, { prev: moves[i - 1] }), pv: before.pv } : null,
    reply: now.best ? tryMove(m.after, now.best) : null, pv: now.pv, chance: c,
  }
}

/** Bewertung für den Balken. Steht das Matt schon auf dem Brett, ist sie als ±10000 gespeichert. */
export const shownScore = (e: PlyEval): Score => (!e.best && Math.abs(e.cp ?? 0) === 10_000 ? { cp: null, mate: e.cp! > 0 ? 1 : -1 } : scoreOf(e))

/** Was der Balken neben dem Brett zeigt: Gewinnchance von Weiß in Prozent, kurze Zahl und dasselbe in Worten */
export interface BarValue { white: number; short: string; words: string }
export function barValue(e: PlyEval): BarValue {
  const s = shownScore(e)
  const white = winPercent(s)
  if (s.mate === null) return { white, short: (Math.abs(s.cp ?? 0) / 100).toFixed(Math.abs(s.cp ?? 0) < 995 ? 1 : 0).replace('.', ','), words: describeScore(s) }
  const side = s.mate > 0 ? 'Weiß' : 'Schwarz'
  const n = Math.abs(s.mate)
  if (!e.best) return { white, short: 'M', words: `Schachmatt: ${side} hat gewonnen` }
  return { white, short: `M${n}`, words: n === 1 ? `${side} kann im nächsten Zug mattsetzen` : `${side} kann in ${n} Zügen mattsetzen` }
}

/** Genauigkeit, wenn die selbst verbesserten Züge (Index) von Anfang an gespielt worden wären. */
export function improvedAccuracy(r: Pick<GameReport, 'classes' | 'losses'>, evals: PlyEval[], moves: Move[], me: Color, improved: ReadonlySet<number>): number {
  const own = moves.flatMap((m, i) => (m.color === me ? [i] : []))
  return accuracyOf(own.map((i) => (improved.has(i) || r.classes[i] === 'book' ? 0 : r.losses[i]!)), own.map((i) => moveWeight(evals[i]!)))
}

// ---- Gegen den Coach spielen ----
export interface LiveComment { move: Move; cls: MoveClass; verdict: string; why: string[]; loss: number }

/** Beim Spielen ist der Coach selbst der Gegner und spricht in der Ich-Form. */
export const asRival = (text: string[]) => text.map((t) => t
  .replace(/^Der Gegner kann /, 'Danach kann ich ')
  .replace(/^Danach kann der Gegner in (.*) mattsetzen/, 'Danach kann ich dich in $1 mattsetzen')
  .replace(/^Der Gegner antwortet: /, 'Stark dagegen ist: ')
  .replace('Der Gegner drohte: ', 'Ich drohte: ')
  .replace(/^Der Gegner schlägt /, 'Ich schlage ')
  .replace('Kurz darauf spielt der Gegner ', 'Kurz darauf spiele ich ')
  .replace('bekommt der Gegner ', 'bekomme ich ')
  .replace(/(Damit droht er|Kurz darauf droht der Gegner) Matt/, (x) => (x.startsWith('Damit') ? 'Damit drohe ich Matt' : 'Kurz darauf drohe ich Matt')))

/** Rückmeldung zum eigenen Zug, sobald er gespielt ist. `before`/`after` aus eigener Sicht, `replyPv` = beste Antwort. */
export function liveComment(m: Move, best: string | null, before: Score, after: Score, bestPv: string[], replyPv: string[], theory: boolean, level = 800, prev: Move | null = null): LiveComment {
  const isBest = uciOf(m) === best || m.san.endsWith('#')
  const loss = isBest ? 0 : Math.max(0, winPercent(before) - winPercent(after))
  const cls: MoveClass = theory && loss < 10 ? 'book' : classify(isBest ? 0 : Math.max(0, levelWin(before, level) - levelWin(after, level)), isBest, givesAway(m, before, after, replyPv), before, after)
  const bad = isErrorClass(cls) || cls === 'inaccuracy'
  const why = bad
    ? withoutSolution(explainMistake({ fen: m.before, played: uciOf(m), bestPv, replyPv, before, after }).text)
    : explainGood(m.before, [uciOf(m), ...replyPv], null, undefined, false, { prev, after })
  if (bad && !why.length) why.push(standing(before, after))
  return { move: m, cls, verdict: verdictOf(cls, true), why: asRival(why.slice(0, 2)), loss }
}

/** Was der Coach zu seinem eigenen Zug sagt. `gain` = so viel Gewinnchance hat mir sein Zug geschenkt (gerechnet, in Prozentpunkten). */
export function rivalTalk(last: Move, me: Color, gain: number | null): string[] {
  if (last.san.endsWith('#')) return ['Das ist Schachmatt.']
  if (gain !== null && gain >= 15) return ['Mein letzter Zug war ein Fehler. Siehst du, wie du ihn ausnutzt?']
  if (last.san.endsWith('+')) return ['Schach! Bring deinen König in Sicherheit.']
  const t = threatMoves(last.after, me)[0]
  if (!t) return []
  return t.move.san.endsWith('#') ? ['Pass auf: Ich drohe, dich mattzusetzen.'] : [`Pass auf: Ich drohe, ${pieceOf(t.move.captured!, me, me, 'akk')} zu schlagen.`]
}

// ---- Aufgaben ----
/** Worum es in einer Lichess-Aufgabe geht. Kommt aus ihren Kennzeichen und verrät keinen Zug. */
export function puzzleGoal(p: Pick<Puzzle, 'themes'>): string {
  const n = p.themes.map((t) => t.match(/^mateIn(\d)$/)?.[1]).find(Boolean)
  if (n === '1') return 'Setze in einem Zug matt'
  if (n && Number(n) <= 4) return `Setze in ${{ 2: 'zwei', 3: 'drei', 4: 'vier' }[n]} Zügen matt`
  if (p.themes.includes('mate')) return 'Setze deinen Gegner matt'
  if (p.themes.includes('equality')) return 'Rette deine Stellung'
  if (p.themes.includes('crushing')) return 'Hol dir einen entscheidenden Vorteil'
  if (p.themes.includes('advantage')) return 'Hol dir einen Vorteil'
  return 'Finde den besten Zug'
}
