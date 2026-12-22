import { Chess, formatLine, material, opposite, PIECE, playMoves, toGerman, tryMove, turnOf, type Color, type Move, type Square } from './chess'
import type { Score } from './eval'
import { captureGain, discoveredTarget, forkTargets, isBackRankMate, lineTactics } from './facts'

export interface ExplainInput {
  fen: string
  /** gespielter Zug (SAN oder UCI) */
  played: string
  /** beste Fortsetzung in der Stellung vor dem Zug, beginnend mit meinem besten Zug (UCI) */
  bestPv: string[]
  /** beste Antwort des Gegners nach dem gespielten Zug (UCI) */
  replyPv: string[]
  /** Bewertungen aus meiner Sicht */
  before: Score
  after: Score
}
export interface Explanation { motifs: string[]; text: string[] }

/** Materialänderung für `color` entlang der Variante; hört erst auf, wenn kein Schlagabtausch mehr läuft. */
export function lineSwing(fen: string, pv: string[], color: Color, min = 3, max = 9): number {
  const moves = playMoves(fen, pv.slice(0, max + 1))
  let end = fen
  for (let i = 0; i < Math.min(moves.length, max); i++) {
    end = moves[i]!.after
    if (i + 1 >= min && !moves[i + 1]?.captured) break
  }
  return material(end, color) - material(fen, color)
}

const NAMES = { pin: 'eine Fesselung', skewer: 'ein Spieß' }
const pieceAt = (fen: string, sq: Square) => new Chess(fen, { skipValidation: true }).get(sq)!
const list = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} und ${xs[xs.length - 1]}`)

interface Tactic { motif: string; text: string }

/** Welche Taktik steckt nachweisbar in diesem Zug? `pv` beginnt mit dem Zug selbst. */
function tacticOf(m: Move, pv: string[], mine: boolean): Tactic | null {
  const swing = lineSwing(m.before, pv, m.color)
  const who = mine ? 'deine' : 'die gegnerische'
  const san = toGerman(m.san)
  const gain = m.captured ? captureGain(m) : 0
  if (m.captured && gain >= 1 && swing >= 1) {
    const c = new Chess(m.before)
    const target = m.isEnPassant() ? null : m.to
    const undefended = target !== null && c.attackers(target, opposite(m.color)).length === 0
    const p = PIECE[m.captured]
    const pron = m.captured === 'q' ? 'Sie' : 'Er'
    return {
      motif: 'hangingPiece',
      text: mine
        ? `Mit ${san} konntest du ${p.akk} auf ${m.to} gewinnen. ${undefended ? `${pron} war nicht gedeckt.` : 'Der Tausch dort lohnt sich für dich.'}`
        : `Der Gegner kann mit ${san} ${p.deinen} auf ${m.to} gewinnen. ${undefended ? `${pron} ist nicht gedeckt.` : 'Der Tausch dort lohnt sich für ihn.'}`,
    }
  }
  if (swing < 1 && !m.san.endsWith('+')) return null
  const next = playMoves(m.before, pv.slice(0, 3))[2]
  const fork = forkTargets(m)
  if (fork.length && next && fork.includes(next.to) && swing >= 1) {
    const names = fork.map((sq) => PIECE[pieceAt(m.after, sq).type].akk)
    return { motif: 'fork', text: `${san} ist eine Gabel: Der Zug greift ${list(names)} zugleich an.${mine ? ' Das konntest du spielen.' : ''}` }
  }
  if (swing < 1) return null
  const line = lineTactics(m.after, m.color).find((t) => t.by === m.to && next && (next.to === t.front || next.to === t.back))
  if (line) {
    const f = PIECE[pieceAt(m.after, line.front).type]
    const b = PIECE[pieceAt(m.after, line.back).type]
    return { motif: line.kind, text: `${san} ist ${NAMES[line.kind]}: ${f.nom[0]!.toUpperCase()}${f.nom.slice(1)} auf ${line.front} steht vor ${b.name === 'Dame' ? 'der Dame' : `dem ${b.name === 'Bauer' ? 'Bauern' : b.name}`} auf ${line.back}.${mine ? ' Das konntest du spielen.' : ''}` }
  }
  const disc = discoveredTarget(m)
  if (disc && next && next.from === disc.by && next.to === disc.target) {
    const by = PIECE[pieceAt(m.after, disc.by).type]
    return { motif: 'discoveredAttack', text: `${san} ist ein Abzug: Er öffnet die Linie für ${who} ${by.name === 'Dame' ? 'Dame' : `Figur`} auf ${disc.by}, die jetzt ${PIECE[pieceAt(m.after, disc.target).type].akk} auf ${disc.target} angreift.` }
  }
  return null
}

const mateMotif = (n: number) => (n <= 4 ? [`mateIn${n}`] : [])

/** Begründet einen Fehler ausschließlich mit nachgerechneten Tatsachen. Leer = kein klarer Grund erkennbar. */
export function explainMistake(x: ExplainInput): Explanation {
  const me = turnOf(x.fen)
  const played = tryMove(x.fen, x.played)
  const motifs = new Set<string>()
  const text: string[] = []
  if (!played) return { motifs: [], text: [] }
  const best = x.bestPv[0] ? tryMove(x.fen, x.bestPv[0]) : null

  // 1. Eigenes Matt verpasst
  const missedMate = x.before.mate !== null && x.before.mate > 0 && !(x.after.mate !== null && x.after.mate > 0) && !played.san.endsWith('#')
  if (missedMate && best) {
    const n = x.before.mate!
    text.push(n === 1 ? `Du hattest Matt in einem Zug: ${toGerman(best.san)}.` : `Du hattest Matt in ${n} Zügen: ${formatLine(x.fen, x.bestPv, n * 2 - 1)}.`)
    mateMotif(n).forEach((m) => motifs.add(m))
    const last = playMoves(x.fen, x.bestPv.slice(0, n * 2 - 1)).at(-1)
    if (last && isBackRankMate(last)) motifs.add('backRankMate')
  }

  const reply = x.replyPv[0] ? tryMove(played.after, x.replyPv[0]) : null
  // 2. Gegner kann jetzt mattsetzen
  if (reply && x.after.mate !== null && x.after.mate < 0 && !(x.before.mate !== null && x.before.mate < 0)) {
    const n = -x.after.mate
    text.push(n === 1 ? `Jetzt kann der Gegner in einem Zug mattsetzen: ${toGerman(reply.san)}.` : `Jetzt kann der Gegner in ${n} Zügen mattsetzen: ${formatLine(played.after, x.replyPv, n * 2 - 1)}.`)
    mateMotif(n).forEach((m) => motifs.add(m))
    const last = playMoves(played.after, x.replyPv.slice(0, n * 2 - 1)).at(-1)
    if (last && isBackRankMate(last)) motifs.add('backRankMate')
  } else if (reply && !missedMate) {
    // 3. Was gewinnt der Gegner? Eigenes Schlagen davor wird gegengerechnet (Tausch ist kein Einstellen).
    const wonBefore = played.captured ? PIECE[played.captured].value : 0
    const net = lineSwing(played.after, x.replyPv, me, 1) + wonBefore
    if (net <= -1) {
      const t = tacticOf(reply, x.replyPv, false)
      if (t) {
        motifs.add(t.motif)
        text.push(t.text)
      } else if (net <= -2) text.push(`Danach verlierst du Material im Wert von etwa ${-net} Bauern: ${formatLine(played.after, x.replyPv, 5)}.`)
    }
  }

  // 4. Verpasste Gelegenheit
  if (best && !missedMate && best.san !== played.san && text.length < 2) {
    const t = tacticOf(best, x.bestPv, true)
    const already = played.captured && best.to === played.to
    if (t && !already) {
      motifs.add(t.motif)
      text.push(t.text)
    }
  }
  return { motifs: [...motifs], text }
}
