import { LADDER } from '../data/themes'
import type { Settings } from './settings'
import type { Weakness } from './weakness'

export type BlockKind = 'puzzle-review' | 'opening-review' | 'mistake-review' | 'endgame-review' | 'tactics' | 'check' | 'hanging' | 'opening-new' | 'endgame' | 'game'

export interface Block {
  id: string
  kind: BlockKind
  title: string
  /** Warum das heute dran ist – nur aus echten Zahlen */
  why: string
  minutes: number
  count?: number
  themes?: string[]
  openingId?: string
  lineId?: string
  endgameId?: string
}
export interface Plan { blocks: Block[]; round: number; progress: Record<string, number> }

export interface PlanInput {
  minutes: Settings['minutes']
  /** Fortlaufende Nummer des Trainingstags, für den Wechsel zwischen Themen */
  dayIndex: number
  round: number
  due: { puzzle: number; opening: number; mistake: number; endgame: string[] }
  weaknesses: Weakness[]
  /** Stufe der Lernreihenfolge (Index in LADDER, LADDER.length = fertig) und bisherige Versuche dort */
  stage: number
  stageStat: { hits: number; tries: number }
  newLine: { openingId: string; openingName: string; lineId: string; lineName: string; isFirst: boolean } | null
  endgame: { id: string; name: string } | null
  games: { analysed: number; blunders: number }
}

/** Minuten je Einheit, bewusst großzügig gerechnet */
const MIN = { puzzle: 0.75, opening: 0.25, mistake: 1, endgame: 4, line: 3, check: 1.2, hanging: 0.4 }
const plural = (n: number, one: string, many: string) => (n === 1 ? one : `${n} ${many}`)

/** Etwa die Hälfte Taktik, ein Viertel Eröffnungen, der Rest eigene Partien und Endspiele. Fälliges zuerst. */
export function buildPlan(x: PlanInput): Plan {
  const T = x.minutes
  const turn = x.dayIndex + x.round
  const review: Block[] = []
  const rest: Block[] = []
  let tactics = T * 0.5
  let opening = T * 0.25
  let own = T * 0.25

  const cap = (due: number, budget: number, per: number) => Math.min(due, Math.max(1, Math.floor(budget / per)))
  const more = (n: number, due: number) => (due > n ? ` Heute ${n}, der Rest folgt in den nächsten Tagen.` : '')
  if (x.due.puzzle) {
    const n = cap(x.due.puzzle, tactics * 0.6, MIN.puzzle)
    review.push({ id: 'puzzle-review', kind: 'puzzle-review', title: 'Alte Aufgaben wiederholen', count: n, minutes: n * MIN.puzzle, why: `${plural(x.due.puzzle, 'Eine Aufgabe', 'Aufgaben')}, die du nicht gelöst hattest, ${x.due.puzzle === 1 ? 'ist' : 'sind'} heute wieder dran.${more(n, x.due.puzzle)}` })
    tactics -= n * MIN.puzzle
  }
  if (x.due.opening) {
    const n = cap(x.due.opening, opening, MIN.opening)
    review.push({ id: 'opening-review', kind: 'opening-review', title: 'Eröffnungszüge abfragen', count: n, minutes: n * MIN.opening, why: `${plural(x.due.opening, 'Eine gelernte Stellung ist', 'gelernte Stellungen sind')} heute fällig, bevor du sie vergisst.${more(n, x.due.opening)}` })
    opening -= n * MIN.opening
  }
  if (x.due.mistake) {
    const n = cap(x.due.mistake, own * 0.7, MIN.mistake)
    review.push({ id: 'mistake-review', kind: 'mistake-review', title: 'Eigene Fehler verbessern', count: n, minutes: n * MIN.mistake, why: `${plural(x.due.mistake, 'Eine Stellung', 'Stellungen')} aus deinen eigenen Partien ${x.due.mistake === 1 ? 'ist' : 'sind'} dran. Finde diesmal den besseren Zug.${more(n, x.due.mistake)}` })
    own -= n * MIN.mistake
  }

  // Vorrang für den schwächeren Bereich, sonst im Wechsel – kurze Tage schaffen nicht beides.
  const phase = x.weaknesses.find((w) => w.kind === 'phase')
  const wantEndgame = phase?.key === 'phase:endgame' || (phase?.key !== 'phase:opening' && turn % 2 === 1)
  const eg = x.due.endgame[0]
  const endgameBlock = (): Block | null =>
    eg
      ? { id: 'endgame-review', kind: 'endgame-review', title: 'Endspiel wiederholen', endgameId: eg, minutes: MIN.endgame, why: 'Dieses Endspiel hast du schon geübt. Heute ist es zur Wiederholung fällig.' }
      : x.endgame
        ? { id: 'endgame', kind: 'endgame', title: `Endspiel: ${x.endgame.name}`, endgameId: x.endgame.id, minutes: MIN.endgame, why: phase?.key === 'phase:endgame' ? phase.why : 'Das nächste Grundendspiel, das du noch nicht geschafft hast. So gewinnst du gewonnene Partien auch wirklich.' }
        : null
  const lineBlock = (): Block | null =>
    x.newLine
      ? { id: 'opening-new', kind: 'opening-new', title: `Neue Züge: ${x.newLine.openingName}`, openingId: x.newLine.openingId, lineId: x.newLine.lineId, minutes: MIN.line, why: phase?.key === 'phase:opening' ? phase.why : x.newLine.isFirst ? `Dein Einstieg in „${x.newLine.openingName}“: ${x.newLine.lineName}.` : `Die nächste Variante, die du noch nicht kennst: ${x.newLine.lineName}.` }
      : null
  // Viele fällige Stellungen: erst festigen, dann Neues.
  const line = x.due.opening > 25 ? null : lineBlock()
  const end = endgameBlock()
  const extra: Block[] = []
  const used = (l: Block[]) => l.reduce((n, b) => n + b.minutes, 0)
  if (T === 10 && used(review) >= 4) {
    // Kurzer Tag mit vielen Wiederholungen: nichts Neues dazu
  } else if (T >= 40) {
    if (line) extra.push(line)
    if (end) extra.push(end)
  } else {
    const first = wantEndgame ? (end ?? line) : (line ?? end)
    if (first) extra.push(first)
    const second = first === end ? line : end
    if (T >= 20 && second && opening + own - first!.minutes >= second.minutes) extra.push(second)
  }
  for (const b of extra) {
    if (b.kind === 'opening-new') opening -= b.minutes
    else own -= b.minutes
  }

  // Patzer-Vermeidung gehört zur Taktikzeit: an kurzen Tagen im Wechsel, sonst immer.
  const habit = turn % 2 === 0 ? 'hanging' : 'check'
  if (T >= 20 || turn % 2 === 0) {
    const n = habit === 'check' ? (T >= 40 ? 4 : 3) : T >= 40 ? 8 : 5
    const why = x.games.analysed >= 5 ? `In deinen letzten ${x.games.analysed} Partien waren es ${x.games.blunders} Patzer. Dieser Blick vor jedem Zug verhindert die meisten.` : 'Die wichtigste Gewohnheit auf deinem Niveau: vor jedem Zug alle Figuren prüfen.'
    rest.push(habit === 'check' ? { id: 'check', kind: 'check', title: 'Patzer-Check: drei Fragen', count: n, minutes: n * MIN.check, why } : { id: 'hanging', kind: 'hanging', title: 'Hängende Figuren finden', count: n, minutes: n * MIN.hanging, why })
    tactics -= rest[0]!.minutes
  }
  const n = Math.max(3, Math.round(Math.min(tactics, T - used(review) - used(extra) - used(rest)) / MIN.puzzle))
  const motif = x.weaknesses.filter((w) => w.kind === 'motif')
  const top = motif[0]
  const stage = LADDER[x.stage]
  rest.push(
    top
      ? { id: 'tactics', kind: 'tactics', title: `Taktik: ${top.title}`, themes: motif.slice(0, 2).map((w) => w.key), count: n, minutes: n * MIN.puzzle, why: top.why }
      : stage
        ? { id: 'tactics', kind: 'tactics', title: `Taktik: ${stage.name} und Gemischtes`, count: n, minutes: n * MIN.puzzle, why: x.stageStat.tries ? `Stufe ${x.stage + 1} deiner Lernreihenfolge. Bisher ${x.stageStat.hits} von ${x.stageStat.tries} ohne Hilfe gelöst.` : `Stufe ${x.stage + 1} deiner Lernreihenfolge: ${stage.what}` }
        : { id: 'tactics', kind: 'tactics', title: 'Taktik gemischt', count: n, minutes: n * MIN.puzzle, why: 'Alle Motive der Lernreihenfolge sitzen. Gemischte Aufgaben halten sie wach.' },
  )
  rest.push(...extra)
  if (T >= 40) rest.push({ id: 'game', kind: 'game', title: 'Partie gegen den Computer', minutes: Math.max(10, Math.round(own + Math.max(0, opening))), why: x.games.analysed ? 'Wende das Gelernte in einer ganzen Partie an. Danach siehst du deine Fehler.' : 'Du hast noch keine analysierte Partie. Aus deinen eigenen Fehlern lernst du am meisten.' })
  return { blocks: [...review, ...rest].map((b) => ({ ...b, minutes: Math.max(1, Math.round(b.minutes)) })), round: x.round, progress: {} }
}
