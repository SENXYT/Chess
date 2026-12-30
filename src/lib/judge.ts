import { turnOf, uciOf, type Color, type Move } from './chess'
import { engine } from './engine'
import { missedShortMate, negate, winPercent, type Score } from './eval'
import { explainMistake, givesAway } from './explain'

export interface Verdict {
  good: boolean
  /** verlorene Gewinnchance in Prozentpunkten */
  loss: number
  /** Was darauf folgt, beginnend mit der Antwort des Gegners (UCI) */
  reply: string[]
  best: string[]
  text: string[]
}

/** Sagt, was gegen einen Zug spricht, ohne die Lösung zu verraten. Den Gegenzug nennt die Oberfläche schon selbst, deshalb steht er hier nicht noch einmal. */
export function verdictText(v: Verdict): string[] {
  if (v.text.length) return v.text.map((t) => t.replace(/^Der Gegner antwortet: [^.]*\. /, ''))
  if (v.loss < 5) return ['Der Zug schadet nicht, aber gesucht ist ein stärkerer.']
  return ['Es gibt hier einen Zug, der deutlich mehr bringt.']
}

/** Vergleicht einen Zug mit dem besten und liefert gleich die Widerlegung mit. Höchstens 5 Prozentpunkte schlechter = gut. */
export async function judgeMove(fen: string, m: Move, me: Color = turnOf(fen), signal?: AbortSignal): Promise<Verdict> {
  if (m.san.endsWith('#')) return { good: true, loss: 0, reply: [], best: [uciOf(m)], text: [] }
  const b = (await engine.analyse({ fen, nodes: 150_000, signal })).lines[0]
  const a = (await engine.analyse({ fen: m.after, nodes: 150_000, signal })).lines[0]
  if (!b) return { good: false, loss: 0, reply: [], best: [], text: [] }
  // Keine Antwort möglich und kein Matt: Patt
  const after: Score = a ? negate(a) : { cp: 0, mate: null }
  const loss = winPercent(b) - winPercent(after)
  const reply = a?.pv ?? []
  const text = a ? explainMistake({ fen, played: uciOf(m), bestPv: [], compare: b.pv, replyPv: reply, before: b, after, me }).text : ['Das ist Patt: Der Gegner hat keinen Zug mehr, und die Partie endet unentschieden.']
  // In entschiedenen Stellungen ändert sich die Gewinnchance kaum: Verschenkte Figuren und Matts zählen trotzdem.
  return { good: loss < 5 && !missedShortMate(b, after) && !givesAway(m, b, after, reply), loss, reply, best: b.pv, text }
}
