import type { Color } from './chess'
import { posKey, tryMove } from './chess'
import type { Score } from './eval'
import { explainGood, explainMistake } from './explain'
import type { DrillItem, Line } from './repertoire'
import { moveWords } from './words'

/** Ein Gegnerzug in einer Stellung der App-Eröffnungen. Vorab gerechnet von `scripts/build-replies.ts`, steht in public/data/antworten.json. */
export interface Reply {
  san: string
  /** so viele von 100 Spielern unter 1300 ziehen das hier (Lichess) */
  share: number
  /** Bewertungen vor und nach dem Zug aus Sicht des Gegners. Fehlt alles ab hier: Der Zug hat eine eigene Variante. */
  before?: Score
  after?: Score
  /** meine Antwort und wie es weitergeht (UCI) */
  pv?: string[]
  /** Die Antwort ist derselbe Zug, den man an dieser Stelle ohnehin gelernt hat. */
  normal?: boolean
}
export type Replies = Record<string, Reply[]>
/** fehler = lässt sich handfest bestrafen, schwach = ich stehe danach besser, verloren = verliert auch, wie alles an dieser Stelle, gut = geht genauso */
export type ReplyKind = 'fehler' | 'schwach' | 'verloren' | 'gut'

let data: Promise<Replies> | null = null
export function loadReplies(): Promise<Replies> {
  if (!data) {
    data = fetch(new URL('data/antworten.json', document.baseURI)).then((r) => {
      if (!r.ok) throw new Error('Antworten fehlen')
      return r.json() as Promise<Replies>
    })
    data.catch(() => (data = null))
  }
  return data
}

const cp = (s: Score) => (s.mate !== null ? Math.sign(s.mate) * 2000 : (s.cp ?? 0))
/** Ab diesem Verlust (Hundertstel eines Bauern) ist der Zug ein Fehler, wenn sich auch zeigen lässt, was er kostet */
const BAD = 80
/** Ab hier steht der Gegner schon vor seinem Zug klar auf Verlust */
const LOST = -300
const reason = (fen: string, r: Reply, me: Color) => explainMistake({ fen, played: r.san, bestPv: [], replyPv: r.pv!, before: r.before!, after: r.after!, me })

export function replyKind(fen: string, r: Reply, me: Color): ReplyKind {
  const loss = cp(r.before!) - cp(r.after!)
  if (loss < BAD) return cp(r.before!) <= LOST ? 'verloren' : 'gut'
  return reason(fen, r, me).clear ? 'fehler' : cp(r.after!) <= -BAD ? 'schwach' : 'gut'
}

/** Was bringt mir der Zug, und was spiele ich dagegen? Nur nachgerechnete Tatsachen. */
export function replyText(fen: string, r: Reply, me: Color): string[] {
  const m = tryMove(fen, r.san)!, mine = tryMove(m.after, r.pv![0]!)!
  const kind = replyKind(fen, r, me)
  if (kind === 'fehler') return reason(fen, r, me).text
  if (r.normal) return [`Spiel weiter wie gelernt: ${moveWords(mine)}.`]
  const why = m.captured && mine.captured && mine.to === m.to ? 'Du schlägst einfach zurück.' : explainGood(m.after, r.pv!, null, me)[0]
  return [`Gute Antwort: ${moveWords(mine)}.${why ? ` ${why}` : ''}`]
}

/** Andere Züge als der gerade gelernte, häufigste zuerst */
export const otherReplies = (all: Replies, key: string, san: string): Reply[] => (all[key] ?? []).filter((r) => r.san !== san)

/** Gibt es in diesen Varianten etwas zu bestrafen? Hört beim ersten Fehler auf, denn alle zu begründen dauert spürbar. */
export const canPunish = (lines: Line[], all: Replies): boolean =>
  lines.some((l) => l.steps.some((s) => !s.mine && otherReplies(all, s.key, s.san).some((r) => r.pv && replyKind(s.fenBefore, r, l.color) === 'fehler')))

/** Übung: Der Gegner macht einen Fehler, ich finde die Strafe. Jede Stellung nur einmal, die häufigsten Fehler zuerst. */
export function punishItems(lines: Line[], all: Replies, openingName: string): DrillItem[] {
  const out = new Map<string, { share: number; item: DrillItem }>(), seen = new Set<string>()
  for (const l of lines)
    l.steps.forEach((s, i) => {
      if (s.mine) return
      for (const r of otherReplies(all, s.key, s.san)) {
        if (!r.pv || seen.has(`${s.key}|${r.san}`)) continue
        seen.add(`${s.key}|${r.san}`)
        if (replyKind(s.fenBefore, r, l.color) !== 'fehler') continue
        const m = tryMove(s.fenBefore, r.san)!, key = posKey(m.after)
        if (out.has(key)) continue
        out.set(key, { share: r.share, item: { id: `strafe:${key}`, openingId: l.openingId, openingName, color: l.color, key, fen: m.after, san: tryMove(m.after, r.pv[0]!)!.san, why: reason(s.fenBefore, r, l.color).text.join(' '), before: [...l.steps.slice(0, i).map((x) => x.san), m.san], lineName: l.name, line: r.pv } })
      }
    })
  return [...out.values()].sort((a, b) => b.share - a.share).map((x) => x.item)
}
