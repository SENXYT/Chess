import { Chess, material, opposite, PIECE, playMoves, tryMove, turnOf, uciOf, type Color, type Move, type PieceSymbol, type Square } from './chess'
import { missedShortMate, walksIntoMate, type Score } from './eval'
import { captureGain, discoveredTarget, forkTargets, hangingSquares, isBackRankMate, lineTactics, mateInOne, winningCaptures, withTurn } from './facts'
import { quietGood, quietWeak } from './quiet'
import { cap, inline, list, moveWords, pieceOf, pron, withPiece } from './words'

export interface ExplainInput {
  fen: string
  /** gespielter Zug (SAN oder UCI) */
  played: string
  /** beste Fortsetzung in der Stellung vor dem Zug, beginnend mit dem besten Zug (UCI) */
  bestPv: string[]
  /** beste Antwort nach dem gespielten Zug (UCI) */
  replyPv: string[]
  /** Bewertungen aus Sicht der Seite, die gezogen hat */
  before: Score
  after: Score
  /** Wer liest die Erklärung? Standard: die Seite, die gezogen hat */
  me?: Color
  /** Beste Fortsetzung nur zum Vergleichen, wenn `bestPv` leer ist, damit nichts verraten wird */
  compare?: string[]
}
/** `clear` = der Grund ist handfest: Matt oder Material, keine Frage des Geschmacks. */
export interface Explanation { motifs: string[]; text: string[]; clear: boolean }

/** Materialänderung für `color` entlang der Variante; hört erst auf, wenn kein Schlagabtausch mehr läuft. */
export function lineSwing(fen: string, pv: string[], color: Color, min = 3, max = 9): number {
  const end = untilQuiet(fen, pv, min, max).at(-1)?.after ?? fen
  return material(end, color) - material(fen, color)
}
function untilQuiet(fen: string, pv: string[], min: number, max = 9): Move[] {
  const moves = playMoves(fen, pv.slice(0, max + 1))
  for (let i = min; i < Math.min(moves.length, max); i++) if (!moves[i]!.captured) return moves.slice(0, i)
  return settled(moves.slice(0, max))
}
/** Endet die Zugfolge mitten im Schlagabtausch, wird er auf dem Feld noch zu Ende gerechnet. Sonst wäre ein Damentausch ein Damengewinn. */
function settled(moves: Move[]): Move[] {
  const out = [...moves]
  for (let last = out.at(-1); last?.captured && out.length < moves.length + 6; last = out.at(-1)) {
    const back = winningCaptures(last.after).find((w) => w.move.to === last!.to)
    if (!back) break
    out.push(back.move)
  }
  return out
}

const COUNT: Record<PieceSymbol, [string, string]> = { p: ['einen Bauern', 'Bauern'], n: ['einen Springer', 'Springer'], b: ['einen Läufer', 'Läufer'], r: ['einen Turm', 'Türme'], q: ['die Dame', 'Damen'], k: ['', ''] }
const things = (xs: PieceSymbol[]) => list((['q', 'r', 'b', 'n', 'p'] as const).flatMap((t) => {
  const n = xs.filter((x) => x === t).length
  return n ? [n === 1 ? COUNT[t][0] : `${['zwei', 'drei', 'vier', 'fünf'][n - 2] ?? n} ${COUNT[t][1]}`] : []
}))
/** Was wechselt in dieser Zugfolge die Seite? Gleichwertiges hebt sich auf. */
function ledger(moves: Move[], color: Color): { lost: PieceSymbol[]; won: PieceSymbol[] } {
  const lost = moves.flatMap((m) => (m.color !== color && m.captured ? [m.captured] : []))
  const won: PieceSymbol[] = []
  for (const m of moves) {
    if (m.color !== color || !m.captured) continue
    const same = lost.findIndex((t) => PIECE[t].value === PIECE[m.captured!].value)
    if (same >= 0) lost.splice(same, 1)
    else won.push(m.captured)
  }
  return { lost, won }
}
const sum = (xs: PieceSymbol[]) => xs.reduce((a, t) => a + PIECE[t].value, 0)
/** Materialwert, vorstellbar gemacht */
const worth = (n: number) => (n <= 1 ? 'einen Bauern' : n === 2 ? 'zwei Bauern' : `etwa so viel wie ${n < 5 ? 'einen Springer' : n < 8 ? 'einen Turm' : 'eine Dame'}`)

/**
 * Schenkt der Zug nachweislich eine Figur her oder läuft in ein schnelles Matt? In schon verlorenen oder klar gewonnenen Stellungen
 * ändert sich die Gewinnchance dabei kaum, ein Fehler ist es trotzdem. Bewertungen aus Sicht des Ziehenden, der Zug ist nicht der beste.
 */
export function givesAway(m: Move, before: Score, after: Score, replyPv: string[]): boolean {
  if (before.mate !== null && before.mate < 0) return false
  if (after.mate !== null) return after.mate < 0 && after.mate >= -2
  if (before.mate === null && (before.cp ?? 0) - (after.cp ?? 0) < 300) return false
  return lineSwing(m.after, replyPv, m.color, 1) + (m.captured ? PIECE[m.captured].value : 0) <= -2
}

const cpOf = (s: Score) => (s.mate !== null ? Math.sign(s.mate) * 1200 : Math.max(-1200, Math.min(1200, s.cp ?? 0)))
const board = (fen: string) => new Chess(fen, { skipValidation: true })
const at = (fen: string, sq: Square) => board(fen).get(sq)!
const kann = (c: Color, me: Color) => (c === me ? 'kannst du' : 'kann der Gegner')
/** Feld der geschlagenen Figur (beim Schlagen im Vorbeigehen nicht das Zielfeld) */
const victim = (m: Move) => (m.isEnPassant() ? ((m.to[0]! + m.from[1]!) as Square) : m.to)

interface Tactic { motif: string; text: string }

/** Warum lohnt sich dieses Schlagen? */
function captureReason(m: Move, me: Color): string {
  const foe = opposite(m.color)
  const taken = m.captured!
  if (m.isEnPassant()) return ''
  if (board(m.before).attackers(m.to, foe).length === 0) return ` ${cap(pron(taken, 'nom'))} ist nicht gedeckt.`
  if (PIECE[taken].value > PIECE[m.piece].value) return ` ${cap(pieceOf(taken, foe, me, 'nom'))} ist mehr wert als ${PIECE[m.piece].nom}. Auch Zurückschlagen gleicht das nicht aus.`
  return ' Auch wenn zurückgeschlagen wird, bleibt am Ende ein Vorteil.'
}

/** Welche Taktik steckt nachweisbar in diesem Zug? `pv` beginnt mit dem Zug selbst. `done` = der Zug wurde gespielt, sonst ist er nur möglich. */
function tacticOf(m: Move, pv: string[], me: Color, done: boolean): Tactic | null {
  const swing = lineSwing(m.before, pv, m.color)
  const foe = opposite(m.color)
  const what = done ? 'Der Zug' : inline(m)
  if (m.captured && captureGain(m) >= 1 && swing >= 1) {
    const it = `${pieceOf(m.captured, foe, me, 'akk')} auf ${victim(m)}`
    return { motif: 'hangingPiece', text: `${done ? `Der Zug gewinnt ${it}.` : `${m.color === me ? 'Du kannst' : 'Der Gegner kann'} ${it} mit ${withPiece(m.piece)} schlagen${m.san.endsWith('+') ? ', mit Schach' : ''}.`}${captureReason(m, me)}` }
  }
  if (swing < 1) return null
  const next = playMoves(m.before, pv.slice(0, 3))[2]
  const fork = forkTargets(m)
  if (fork.length && next && fork.includes(next.to))
    return { motif: 'fork', text: `${what} ist eine Gabel: ${list(fork.map((sq) => pieceOf(at(m.after, sq).type, foe, me, 'nom')))} sind zugleich angegriffen. Nur eine Figur kann sich retten.` }
  const line = lineTactics(m.after, m.color).find((t) => t.by === m.to && next && (next.to === t.front || next.to === t.back))
  if (line) {
    const front = `${pieceOf(at(m.after, line.front).type, foe, me, 'nom')} auf ${line.front}`
    return {
      motif: line.kind,
      text: line.kind === 'pin'
        ? `${what} ist eine Fesselung: ${cap(front)} kann nicht weg, ohne ${pieceOf(at(m.after, line.back).type, foe, me, 'akk')} dahinter preiszugeben.`
        : `${what} ist ein Spieß: ${cap(front)} muss weichen, und dahinter steht ${pieceOf(at(m.after, line.back).type, foe, me, 'nom')}.`,
    }
  }
  const disc = discoveredTarget(m)
  if (disc && next && next.from === disc.by && next.to === disc.target)
    return { motif: 'discoveredAttack', text: `${what} macht den Weg frei: Jetzt greift ${pieceOf(at(m.after, disc.by).type, m.color, me, 'nom')} von ${disc.by} aus ${pieceOf(at(m.after, disc.target).type, foe, me, 'akk')} auf ${disc.target} an.` }
  return null
}

const mateMotif = (n: number) => (n <= 4 ? [`mateIn${n}`] : [])

/** Was hat der gespielte Zug damit zu tun, dass die Figur auf `sq` jetzt verloren geht? */
function causeOf(played: Move, sq: Square, me: Color): string {
  const p = at(played.after, sq)
  if (!p) return ''
  const she = pron(p.type, 'nom'), her = pron(p.type, 'akk')
  const foe = opposite(played.color)
  if (played.to === sq) return played.captured ? '' : hangingSquares(played.before, played.color)?.includes(played.from) ? `Auf ${played.from} war ${she} auch schon in Gefahr, aber ${sq} ist kein sicheres Feld.` : `Vorher auf ${played.from} stand ${she} sicher.`
  const b = board(played.before), a = board(played.after)
  if (b.attackers(sq, played.color).includes(played.from) && !a.attackers(sq, played.color).includes(played.to)) return `Vorher hat ${pieceOf(played.piece, played.color, me, 'nom')} auf ${played.from} ${her} gedeckt.`
  if (hangingSquares(played.before, played.color)?.includes(sq)) return `${cap(she)} war schon vorher in Gefahr, und der Zug hat das nicht gelöst.`
  if (a.attackers(sq, foe).length > b.attackers(sq, foe).length) return `Der Zug hat den Weg dorthin geöffnet.`
  return ''
}

/** Begründet einen Fehler ausschließlich mit nachgerechneten Tatsachen. Leer = kein klarer Grund erkennbar. */
export function explainMistake(x: ExplainInput): Explanation {
  const played = tryMove(x.fen, x.played)
  if (!played) return { motifs: [], text: [], clear: false }
  const mover = turnOf(x.fen)
  const me = x.me ?? mover
  const foe = opposite(mover)
  const motifs = new Set<string>()
  const text: string[] = []
  let clear = true
  const best = x.bestPv[0] ? tryMove(x.fen, x.bestPv[0]) : null

  // 1. Eigenes Matt verpasst
  const missedMate = !!best && x.before.mate !== null && x.before.mate > 0 && (missedShortMate(x.before, x.after) || !(x.after.mate !== null && x.after.mate > 0)) && !played.san.endsWith('#')
  if (missedMate) {
    const n = x.before.mate!
    const line = playMoves(x.fen, x.bestPv.slice(0, n * 2 - 1))
    text.push(`Hier gab es Matt in ${n === 1 ? 'einem Zug' : `${n} Zügen`}: ${moveWords(best)}${n === 1 ? '' : ' ist der Anfang'}.`)
    mateMotif(n).forEach((m) => motifs.add(m))
    if (line.at(-1) && isBackRankMate(line.at(-1)!)) motifs.add('backRankMate')
  }

  const reply = x.replyPv[0] ? tryMove(played.after, x.replyPv[0]) : null
  // 2. Gegner kann jetzt mattsetzen
  if (reply && x.after.mate !== null && x.after.mate < 0 && (!(x.before.mate !== null && x.before.mate < 0) || walksIntoMate(x.before, x.after))) {
    const n = -x.after.mate
    text.push(`Danach ${kann(foe, me)} in ${n === 1 ? 'einem Zug' : `${n} Zügen`} mattsetzen: ${moveWords(reply)}${n === 1 ? '' : ' ist der Anfang'}.`)
    mateMotif(n).forEach((m) => motifs.add(m))
    const last = playMoves(played.after, x.replyPv.slice(0, n * 2 - 1)).at(-1)
    if (last && isBackRankMate(last)) motifs.add('backRankMate')
  } else if (reply && !missedMate) {
    // 3. Was gewinnt die andere Seite? Eigenes Schlagen davor wird gegengerechnet (Tausch ist kein Einstellen).
    const taken = played.captured ? PIECE[played.captured].value : 0
    const net = lineSwing(played.after, x.replyPv, mover, 1) + taken
    if (net <= -1) {
      const t = tacticOf(reply, x.replyPv, me, false)
      if (t) {
        motifs.add(t.motif)
        text.push(t.text)
        const c = reply.captured ? causeOf(played, victim(reply), me) : ''
        if (c) text.push(c)
      }
    }
    // Kein Schlag sofort, aber ein paar Züge später: nur sagen, wenn der bessere Zug das vermieden hätte.
    // Der Grund muss auch zur Größe des Fehlers passen: Ein verlorener Bauer erklärt keine Stellung, die ganz gekippt ist.
    const instead = lineSwing(x.fen, x.bestPv.length ? x.bestPv : (x.compare ?? []), mover)
    const need = Math.min(3, (cpOf(x.before) - cpOf(x.after)) / 200)
    // Holt er sich das Material in derselben Folge wieder, ist nichts verloren.
    const end = settled(playMoves(played.after, x.replyPv.slice(0, 10))).at(-1)
    const stays = !end || material(end.after, mover) - material(played.after, mover) + taken <= -1
    const later = [1, 3, 5].map((min) => ({ min, net: lineSwing(played.after, x.replyPv, mover, min) + taken })).filter((s) => s.net <= -1 && instead - s.net >= 1 && stays)
    const found = later.find((s) => -s.net >= need) ?? (text.length ? undefined : later[0])
    if (found && (!text.length || (-net < need && net - found.net >= 2))) {
      const line = [played, ...untilQuiet(played.after, x.replyPv, found.min)]
      const { lost, won } = ledger(line, mover)
      const when = found.min === 1 ? 'Danach' : 'Kurz darauf'
      const cost = line.some((m) => m.promotion && m.color === foe) ? `${when} ${foe === me ? 'bekommst du' : 'bekommt der Gegner'} eine neue Dame.`
        : sum(lost) > sum(won) ? `${when} ${mover === me ? 'verlierst du' : 'verliert der Gegner'} ${things(lost)}${won.length ? ` und ${mover === me ? 'bekommst' : 'bekommt'} dafür nur ${things(won)}` : ''}.` : ''
      if (cost) text.splice(0, text.length, `${foe === me ? 'Du kannst antworten' : 'Der Gegner antwortet'}: ${moveWords(reply)}. ${cost}`)
    }
  }

  // 4. Verpasste Gelegenheit, aber nur, wenn der gespielte Zug nicht genauso viel holt
  if (best && !missedMate && best.san !== played.san && text.length === 0) {
    const got = lineSwing(x.fen, [uciOf(played), ...x.replyPv], mover, 4)
    const t = tacticOf(best, x.bestPv, me, false)
    // Geht es um mehr als den ersten Schlag, dann sagen, was am Ende herauskommt
    const now = lineSwing(x.fen, x.bestPv, mover, 1)
    const line = [3, 5].map((n) => untilQuiet(x.fen, x.bestPv, n)).find((l) => l.length && material(l.at(-1)!.after, mover) - material(x.fen, mover) - Math.max(0, now) >= 2)
    const more = line && ledger(line, mover)
    if (more && sum(more.won) - sum(more.lost) - Math.max(0, got) >= 1 && !line.some((m) => m.promotion)) {
      if (t) motifs.add(t.motif)
      text.push(`Der Zug lässt eine Chance liegen. ${mover === me ? 'Du konntest' : 'Der Gegner konnte'} ${things(more.won)} gewinnen${more.lost.length ? ` und dafür nur ${things(more.lost)} geben` : ''}: ${inline(best)} war der Anfang.`)
    } else if (t && !(played.captured && best.to === played.to) && lineSwing(x.fen, x.bestPv, mover) - got >= 1) {
      motifs.add(t.motif)
      text.push(`Der Zug lässt eine Chance liegen. ${t.text.replace(/^Du kannst/, 'Du konntest').replace(/^Der Gegner kann/, 'Der Gegner konnte')}`)
    }
  }
  // 5. Rochade verschenkt
  const solid = text.length > 0
  if (text.length < 2 && played.piece === 'k' && !played.san.startsWith('O') && !played.captured && !board(played.before).isCheck()) {
    const r = (fen: string) => fen.split(' ')[2]!.replace(mover === 'w' ? /[^KQ]/g : /[^kq]/g, '')
    if (r(played.before) && !r(played.after)) text.push(`${mover === me ? 'Du darfst' : 'Der Gegner darf'} jetzt nicht mehr rochieren. Der König bleibt eher in der Mitte stehen, wo er leichter angegriffen wird.`)
  }
  // 6. Sonst: Was wäre am Ende mehr drin gewesen? Dass der Gegner etwas angreift, reicht nicht als Grund, das lässt sich meist abwehren.
  if (!solid && reply && x.bestPv.length) {
    const diff = lineSwing(x.fen, x.bestPv, mover) - lineSwing(x.fen, [uciOf(played), ...x.replyPv], mover, 4)
    if (diff >= 1) text.push(`Mit dem besseren Zug ${mover === me ? 'hättest du' : 'hätte der Gegner'} einige Züge später ${worth(diff)} mehr.`)
    else clear = false
  } else if (!solid) clear = false
  // 7. Kein Matt und kein Material: ein kleinerer Grund, der sich trotzdem nachzählen lässt
  if (!text.length) {
    const small = quietWeak(played, x.bestPv, x.replyPv, me, cpOf(x.before) - cpOf(x.after), x.compare)
    if (small) text.push(small)
  }
  return { motifs: [...motifs], text, clear }
}

/** Steht die Figur trotzdem noch ein, wenn man nur Angreifer und Verteidiger zählt? Nötig nach einem Schach: Da darf der Gegner gerade nicht schlagen, später aber schon. */
function stillLoose(fen: string, sq: Square): boolean {
  const b = board(fen), p = b.get(sq)
  if (!p) return true
  const foes = b.attackers(sq, opposite(p.color))
  return foes.length > 0 && (b.attackers(sq, p.color).length === 0 || foes.some((x) => PIECE[b.get(x)!.type].value < PIECE[p.type].value))
}

/** Was war vor dem Zug, und wie steht es danach (aus Sicht des Ziehenden)? */
export interface GoodContext { prev?: Move | null; after?: Score | null }

/** Warum ist dieser Zug gut? Nur nachgerechnete Vorteile, wichtigste zuerst, höchstens drei. `strict` lässt allgemeine Regeln weg. */
export function explainGood(fen: string, pv: string[], score: Score | null = null, meIn?: Color, strict = false, { prev = null, after: scoreAfter = null }: GoodContext = {}): string[] {
  const m = pv[0] ? tryMove(fen, pv[0]) : null
  if (!m) return []
  const mover = m.color, foe = opposite(mover), me = meIn ?? mover
  if (m.san.endsWith('#')) return ['Das ist Schachmatt.']
  const out: string[] = []
  if (score?.mate && score.mate > 0) out.push(`Damit ${mover === me ? 'setzt du' : 'setzt der Gegner'} in ${score.mate} Zügen matt, egal was die andere Seite spielt.`)

  const back = pv[1] ? tryMove(m.after, pv[1]) : null
  /** Wird die gezogene Figur gleich geschlagen? Dann droht sie nichts mehr. */
  const gone = !!back?.captured && back.to === m.to
  // Der Gegner hat hier gerade etwas Gleichwertiges geschlagen: Dann ist es kein Gewinn.
  const recapture = !!m.captured && !!prev?.captured && prev.to === victim(m) && PIECE[m.captured].value <= PIECE[prev.captured].value
  const t = recapture ? null : tacticOf(m, pv, me, true)
  if (t) out.push(t.text)
  else if (recapture) out.push(mover === me ? 'Du schlägst einfach zurück.' : 'Der Gegner schlägt einfach zurück.')
  else if (m.captured) {
    if (captureGain(m) >= 1) out.push(`Der Zug gewinnt ${pieceOf(m.captured, foe, me, 'akk')} auf ${victim(m)}.`)
    else if (!strict && gone && Math.abs(PIECE[m.piece].value - PIECE[m.captured].value) <= 1) out.push(`Hier wird getauscht: ${pieceOf(m.piece, mover, me, 'nom')} gegen ${pieceOf(m.captured, foe, me, 'akk')}.`)
  }

  // Matt verhindert?
  const threat = withTurn(m.before, foe)
  const mateThreat = threat ? mateInOne(threat) : null
  // Ein Schach schiebt die Drohung oft nur auf, und wer trotzdem matt wird, hat nichts verhindert.
  const later = m.san.endsWith('+') && back ? withTurn(back.after, foe) : null
  const doomed = [score, scoreAfter].some((s) => s?.mate != null && s.mate < 0) || (!!later && !!mateInOne(later))
  if (mateThreat && !doomed && !mateInOne(m.after)) out.push(`Der Zug verhindert Matt. ${mover === me ? 'Der Gegner drohte' : 'Du drohtest'}: ${moveWords(mateThreat)}.`)

  // Eigene Figur gerettet?
  const before = hangingSquares(m.before, mover) ?? []
  const after = new Set(winningCaptures(m.after).map((w) => victim(w.move)))
  const check = m.san.endsWith('+')
  const saved = before.filter((sq) => { const now = sq === m.from ? m.to : sq; return !after.has(now) && at(m.before, sq).type !== 'p' && !(check && stillLoose(m.after, now)) })
  if (saved.length) {
    const sq = saved.sort((a, b) => PIECE[at(m.before, b).type].value - PIECE[at(m.before, a).type].value)[0]!
    const p = at(m.before, sq).type
    const how = sq === m.from ? `Der Zug bringt ${pieceOf(p, mover, me, 'akk')} aus der Gefahr` : `Der Zug schützt ${pieceOf(p, mover, me, 'akk')} auf ${sq}`
    out.push(`${how}. ${cap(pron(p, 'nom'))} konnte sonst geschlagen werden.`)
  }

  // Neue Drohung?
  const again = withTurn(m.after, mover)
  if (again && !check && !doomed) {
    const mate = mateInOne(again)
    if (mate && !(gone && mate.from === m.to)) out.push(`Als Nächstes droht Matt: ${moveWords(mate)}.`)
    else if (!mate && !t) {
      const old = new Set(winningCaptures(m.before).map((w) => victim(w.move)))
      const w = winningCaptures(again).find((c) => !old.has(victim(c.move)) && c.gain >= 2 && !(back?.captured && back.to === c.move.from))
      if (w) out.push(`Der Zug droht, ${pieceOf(w.move.captured!, foe, me, 'akk')} auf ${victim(w.move)} zu schlagen.`)
    }
  }
  if (m.san.startsWith('O-O')) out.push('Der König kommt in Sicherheit, und der Turm kommt ins Spiel.')
  if (m.promotion) out.push(`Der Bauer wird zur neuen ${m.promotion === 'q' ? 'Dame' : 'Figur'}.`)
  if (!strict && !out.length && Number(m.before.split(' ')[5]) <= 12) {
    const home = mover === 'w' ? '1' : '8'
    if ((m.piece === 'n' || m.piece === 'b') && m.from[1] === home) out.push(`Der Zug bringt ${pieceOf(m.piece, mover, me, 'akk')} ins Spiel. In der Eröffnung sollen alle Figuren schnell heraus.`)
    else if (m.piece === 'p' && /^[de][45]$/.test(m.to)) out.push('Der Bauer nimmt Platz in der Mitte ein. Von dort kommen die Figuren leichter ins Spiel.')
  }
  const quiet = !strict && !out.length ? quietGood(m, me) : null
  if (quiet) out.push(quiet)
  if (!strict && !out.length && m.san.endsWith('+')) out.push('Der Zug gibt Schach. Die andere Seite muss sofort reagieren.')
  return [...new Set(out)].slice(0, 3)
}
