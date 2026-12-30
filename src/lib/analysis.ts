import { Chess, playMoves, posKey, START_FEN, turnOf, uciOf, type Move } from './chess'
import { db, type GameReport, type GameRow, type MistakeData, type MoveClass, type PlyEval } from './db'
import { EngineDown, engine, type EngineResult, type UciEngine } from './engine'
import { accuracyOf, classify, forColor, isErrorClass, lichessAccuracy, moveWeight, scoreOf, winPercent, type Score } from './eval'
import { explainMistake, givesAway } from './explain'
import { OPENINGS } from '../data/openings'
import { loadNames } from './opening-names'
import { openingLines, type Line } from './repertoire'
import { specialClass } from './special'
import { gameElo, levelWin, ownLevel } from './niveau'
import { ensureCard } from './srs'

const NODES = 300_000
/** Erhöhen, wenn sich Einstufung, Genauigkeit oder Erklärungen ändern: Alte Auswertungen werden dann neu gebaut. */
export const REPORT_VERSION = 9

/** Unter dieser Wertung zählt ein Zug nur als Fehler, wenn sich zeigen lässt, was er kostet. */
const CLEAR_BELOW = 1400

export const gameMoves = (g: Pick<GameRow, 'moves' | 'startFen'>): Move[] => playMoves(g.startFen ?? START_FEN, g.moves)

/** Engine-Ergebnis (Seite am Zug) in eine Bewertung aus Sicht von Weiß umrechnen. */
export function toPlyEval(fen: string, r: EngineResult): PlyEval {
  const c = turnOf(fen)
  if (!r.lines.length) {
    const g = new Chess(fen)
    // Partie zu Ende: Matt = der Spieler am Zug hat verloren, sonst Remis
    return { cp: g.isCheckmate() ? (c === 'w' ? -10_000 : 10_000) : 0, mate: null, best: null, pv: [], alts: [] }
  }
  const [top, ...rest] = r.lines
  return {
    ...forColor({ cp: top!.cp, mate: top!.mate }, c),
    best: top!.pv[0] ?? r.best,
    pv: top!.pv.slice(0, 12),
    alts: rest.map((l) => ({ move: l.pv[0]!, ...forColor({ cp: l.cp, mate: l.mate }, c) })),
  }
}

type Phase = 'opening' | 'middlegame' | 'endgame'
export function phaseOf(fen: string, ply: number): Phase {
  const pieces = fen.split(' ')[0]!.replace(/[^nbrqNBRQ]/g, '')
  const weight = [...pieces.toLowerCase()].reduce((s, p) => s + ({ q: 9, r: 5, b: 3, n: 3 }[p] ?? 0), 0)
  if (weight <= 26) return 'endgame'
  return ply < 20 ? 'opening' : 'middlegame'
}

/** Wo endete mein Repertoire? Gibt den ersten eigenen Zug zurück, der abweicht. */
export function repertoireCheck(g: Pick<GameRow, 'myColor'>, moves: Move[], lines: Line[]): { leftBookAt: number | null; bookExpected: string[]; openingId: string | null; bookPlies: number } {
  const book = new Map<string, Map<string, Set<string>>>()
  for (const l of lines) {
    if (l.color !== g.myColor) continue
    for (const s of l.steps) {
      const m = book.get(s.key) ?? new Map<string, Set<string>>()
      const set = m.get(s.san) ?? new Set<string>()
      set.add(l.openingId)
      m.set(s.san, set)
      book.set(s.key, m)
    }
  }
  let openingId: string | null = null
  let candidates: Set<string> | null = null
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i]!
    const here = book.get(posKey(m.before))
    if (!here) return { leftBookAt: null, bookExpected: [], openingId, bookPlies: i }
    const hit = here.get(m.san)
    if (!hit) {
      if (m.color !== g.myColor) return { leftBookAt: null, bookExpected: [], openingId, bookPlies: i }
      // Nur Züge der Eröffnung erwarten, die gerade gespielt wird
      const want = [...here].filter(([, ids]) => !candidates || [...ids].some((x) => candidates!.has(x))).map(([san]) => san)
      return { leftBookAt: i, bookExpected: want.length ? want : [...here.keys()], openingId, bookPlies: i }
    }
    const nextC: Set<string> = candidates ? new Set([...hit].filter((x) => candidates!.has(x))) : new Set(hit)
    candidates = nextC.size ? nextC : new Set(hit)
    if (candidates.size === 1 && i >= 1) openingId = [...candidates][0]!
  }
  return { leftBookAt: null, bookExpected: [], openingId, bookPlies: moves.length }
}

/** Bis zu welchem Halbzug ist die Partie bekannte Theorie? `known` prüft Stellungsschlüssel in der Eröffnungsliste. */
export function theoryPlies(moves: Move[], known: (key: string) => boolean): number {
  let n = 0
  moves.slice(0, 40).forEach((m, i) => {
    if (known(posKey(m.after))) n = i + 1
  })
  return n
}

/** Hat Stockfish diesen Zug genauso hoch bewertet wie seinen eigenen? */
const tied = (e: PlyEval, uci: string) => e.alts.some((a) => a.move === uci && a.cp === e.cp && a.mate === e.mate)

export function buildReport(g: GameRow, moves: Move[], evals: PlyEval[], lines: Line[], known: (key: string) => boolean = () => false, learned = lines, level = 800): GameReport {
  const rep = repertoireCheck(g, moves, lines)
  const left = learned === lines ? rep : repertoireCheck(g, moves, learned)
  const book = Math.max(rep.bookPlies, g.startFen && g.startFen !== START_FEN ? 0 : theoryPlies(moves, known))
  const classes: MoveClass[] = []
  const losses: number[] = []
  /** Verlust nach Spielstärke: danach richtet sich die Zugart */
  const own: number[] = []
  type Counted = { loss: number; weight: number }
  const mine: Record<Phase, Counted[]> = { opening: [], middlegame: [], endgame: [] }
  const theirs: Counted[] = []
  const moments: GameReport['moments'] = []
  moves.forEach((m, i) => {
    const before = forColor(scoreOf(evals[i]!), m.color)
    const after = forColor(scoreOf(evals[i + 1]!), m.color)
    const isBest = evals[i]!.best === uciOf(m) || m.san.endsWith('#')
    const loss = isBest ? 0 : Math.max(0, winPercent(before) - winPercent(after))
    const felt = isBest ? 0 : Math.max(0, levelWin(before, level) - levelWin(after, level))
    let cls: MoveClass = i < book && loss < 10
      ? 'book'
      : (specialClass({ move: m, prev: moves[i - 1] ?? null, before: evals[i]!, after: evals[i + 1]!, loss, prevLoss: losses[i - 1] ?? 0, own: { loss: felt, prevLoss: own[i - 1] ?? 0 } }) ?? classify(felt, isBest || tied(evals[i]!, uciOf(m)), givesAway(m, before, after, evals[i + 1]!.pv), before, after))
    const x = isErrorClass(cls) ? explainMistake({ fen: m.before, played: uciOf(m), bestPv: evals[i]!.pv, replyPv: evals[i + 1]!.pv, before, after, me: g.myColor }) : null
    // Ohne handfesten Grund lernt man am Anfang nichts daraus
    if (x && !x.clear && cls !== 'blunder' && level < CLEAR_BELOW) cls = 'inaccuracy'
    own.push(felt)
    classes.push(cls)
    losses.push(loss)
    const counted = { loss: cls === 'book' ? 0 : loss, weight: moveWeight(evals[i]!) }
    if (m.color !== g.myColor) return theirs.push(counted)
    mine[phaseOf(m.before, i)].push(counted)
    if (x && isErrorClass(cls)) {
      moments.push({ ply: i, cls, motifs: x.motifs, text: x.text })
    }
  })
  const mineOnly = classes.filter((_, i) => moves[i]!.color === g.myColor)
  const of = (c: 'w' | 'b') => losses.filter((_, i) => moves[i]!.color === c)
  const count = (c: MoveClass) => mineOnly.filter((x) => x === c).length
  const total = (xs: Counted[]) => accuracyOf(xs.map((x) => x.loss), xs.map((x) => x.weight))
  const acc = (xs: Counted[]) => (xs.length >= 3 ? total(xs) : null)
  const li = lichessAccuracy(evals.map((e) => winPercent(scoreOf(e))), moves[0]?.color ?? 'w')
  return {
    v: REPORT_VERSION, level,
    elo: { mine: gameElo(of(g.myColor), level), opponent: gameElo(of(g.myColor === 'w' ? 'b' : 'w'), (g.myColor === 'w' ? g.blackElo : g.whiteElo) ?? level) },
    classes, losses,
    accuracy: total([...mine.opening, ...mine.middlegame, ...mine.endgame]),
    opponentAccuracy: acc(theirs),
    lichess: { mine: li[g.myColor], opponent: li[g.myColor === 'w' ? 'b' : 'w'] },
    phaseAccuracy: { opening: acc(mine.opening), middlegame: acc(mine.middlegame), endgame: acc(mine.endgame) },
    blunders: count('blunder'), mistakes: count('mistake') + count('miss'), inaccuracies: count('inaccuracy'),
    moments, leftBookAt: left.leftBookAt, bookExpected: left.bookExpected, openingId: rep.openingId,
  }
}

/** Genauigkeit einer Partie: der echte Wert von Chess.com, wenn es ihn gibt, sonst unsere Schätzung */
export function gameAccuracy(g: Pick<GameRow, 'myColor' | 'chesscomAccuracy'> & { report: Pick<GameReport, 'accuracy' | 'opponentAccuracy'> }): { mine: number; opponent: number | null; real: boolean } {
  const c = g.chesscomAccuracy
  if (c) return { mine: c[g.myColor], opponent: c[g.myColor === 'w' ? 'b' : 'w'], real: true }
  return { mine: g.report.accuracy, opponent: g.report.opponentAccuracy ?? null, real: false }
}

/** Übungen aus eigenen Fehlern: Stellung davor, bessere Züge, Begründung. */
export function mistakesOf(g: GameRow, moves: Move[]): { id: string; data: MistakeData }[] {
  if (!g.report) return []
  return g.report.moments
    .filter((mo) => g.evals[mo.ply]?.best)
    .map((mo) => {
      const m = moves[mo.ply]!
      const e = g.evals[mo.ply]!
      const best: Score = forColor(scoreOf(e), g.myColor)
      // Der Zug aus der Partie ist nie die Lösung, auch wenn er knapp dahinter liegt
      const accepted = [e.best!, ...e.alts.filter((a) => a.move !== uciOf(m) && winPercent(best) - winPercent(forColor(a, g.myColor)) < 4).map((a) => a.move)]
      return {
        id: `mi:${g.id}:${mo.ply}`,
        data: {
          gameId: g.id, ply: mo.ply, fen: m.before, played: m.san, best: e.best!, bestLine: e.pv, accepted, explanation: mo.text, motifs: mo.motifs,
          label: `${g.white} – ${g.black}, Zug ${m.before.split(' ')[5]}`,
          replyLine: g.evals[mo.ply + 1]?.pv ?? [],
          drop: [Math.round(winPercent(best)), Math.round(winPercent(forColor(scoreOf(g.evals[mo.ply + 1] ?? e), g.myColor)))],
        },
      }
    })
}

/** Alle Varianten zum Erkennen der Eröffnung. `learned(at)`: nur was man zu diesem Zeitpunkt schon gelernt oder als gekonnt markiert hatte. */
export async function repertoireLines(): Promise<{ lines: Line[]; learned: (at: number) => Line[] }> {
  const [user, open, states] = [await db.userLines.toArray(), await db.openingStates.toArray(), new Map((await db.lineStates.toArray()).map((s) => [s.id, s]))]
  const lines = OPENINGS.flatMap((o) => openingLines(o, user))
  const mode = new Map(open.map((o) => [o.id, o]))
  const since = (l: Line) => {
    const o = mode.get(l.openingId), s = states.get(l.id)
    if (o?.mode === 'aus') return Infinity
    return Math.min(s?.learnedAt ?? Infinity, s?.knownAt ?? Infinity, o?.mode === 'kann' ? (o.at ?? Infinity) : Infinity)
  }
  return { lines, learned: (at) => lines.filter((l) => since(l) <= at) }
}

/** Benannte Eröffnungsstellungen. Fehlt die Liste (offline vor dem ersten Laden), zählt nur das eigene Repertoire. */
async function knownTheory(): Promise<(key: string) => boolean> {
  try {
    const names = await loadNames()
    return (k) => k in names
  } catch {
    return () => false
  }
}

/** Nur wirklich ältere: Baut ein Gerät mit der vorigen App-Version neuere Berichte zurück, überschreiben sich zwei Geräte über das Konto endlos. */
export const isOldReport = (r: Pick<GameReport, 'v'>) => (r.v ?? 0) < REPORT_VERSION

/** Baut Auswertungen älterer Fassungen neu, ohne noch einmal zu rechnen, die neuesten Partien zuerst. Übungskarten bekommen die neuen Erklärungen. */
export async function upgradeReports(): Promise<number> {
  const rows: { id: string; at: number }[] = []
  await db.games.each((g) => { if (g.state === 'done' && g.report && isOldReport(g.report)) rows.push({ id: g.id, at: g.at }) })
  if (!rows.length) return 0
  const old = rows.sort((a, b) => b.at - a.at).map((r) => r.id)
  const [rep, known] = [await repertoireLines(), await knownTheory()]
  // In Päckchen speichern: Jedes Speichern lässt offene Seiten neu rechnen
  let ready: { id: string; report: GameReport; data: Map<string, MistakeData> }[] = []
  const save = async () => {
    const list = ready
    ready = []
    await db.transaction('rw', db.games, db.cards, async () => {
      for (const { id, report, data } of list) {
        await db.games.update(id, { report })
        await db.cards.where('id').startsWith(`mi:${id}:`).modify((c) => {
          const d = data.get(c.id)
          if (d) c.mistake = d
        })
      }
    })
  }
  for (const id of old) {
    const g = await db.games.get(id)
    if (!g || g.evals.length !== g.moves.length + 1) continue
    const moves = gameMoves(g)
    const report = buildReport(g, moves, g.evals, rep.lines, known, rep.learned(g.at), await ownLevel(g))
    ready.push({ id, report, data: new Map(mistakesOf({ ...g, report }, moves).map((x) => [x.id, x.data])) })
    if (ready.length >= 25) await save()
    // Luft zum Reagieren: Sonst hakt die App nach einem Update, bis alle Partien durch sind
    await new Promise((go) => setTimeout(go, 20))
  }
  await save()
  return old.length
}

/** Analysiert eine Partie Stellung für Stellung. Jeder Schritt wird gespeichert, damit man jederzeit unterbrechen kann. */
export async function analyseGame(id: string, signal: AbortSignal, e: UciEngine = engine): Promise<void> {
  let g = await db.games.get(id)
  if (!g) return
  const moves = gameMoves(g)
  const fens = [g.startFen ?? START_FEN, ...moves.map((m) => m.after)]
  const evals = [...g.evals]
  for (let i = evals.length; i < fens.length; i++) {
    signal.throwIfAborted()
    const fen = fens[i]!
    const over = new Chess(fen).moves().length === 0
    const r: EngineResult = over ? { best: null, lines: [] } : await e.analyse({ fen, nodes: NODES, multipv: 3, background: true, signal })
    evals.push(toPlyEval(fen, r))
    let go = false
    await db.games.where('id').equals(id).modify((x) => {
      if (x.state === 'done') return
      go = true
      x.evals = [...evals]
    })
    if (!go) return // inzwischen gelöscht oder fertig vom anderen Gerät gekommen
  }
  g = await db.games.get(id)
  if (!g) return // gerade gelöscht
  const rep = await repertoireLines()
  const known = await knownTheory(), level = await ownLevel(g)
  const report = buildReport(g, moves, evals, rep.lines, known, rep.learned(g.at), level)
  const done: GameRow = { ...g, evals, report, state: 'done' }
  if (!(await db.games.update(id, { evals, report, state: 'done' }))) return
  // Alle Fehler werden zu Übungen. Wie viele man übt, wählt man selbst (`mistakeRound`).
  for (const x of mistakesOf(done, moves)) await ensureCard(x.id, 'mistake', { mistake: x.data })
}

// ---- Hintergrundlauf ----
let running: AbortController | null = null
const listeners = new Set<() => void>()
export const isAnalysing = () => running !== null
export function onAnalysis(cb: () => void): () => void {
  listeners.add(cb)
  return () => listeners.delete(cb)
}
const notify = () => listeners.forEach((f) => f())

/** Arbeitet alle vorgemerkten Partien (state = running) ab, neueste zuerst. */
export async function runQueue(): Promise<void> {
  if (running) return
  const ac = new AbortController()
  running = ac
  notify()
  /** Partien, an denen die Rechnung abgestürzt ist: Sie halten die anderen nicht auf. */
  const broken = new Set<string>()
  try {
    for (;;) {
      const next = (await db.games.where('state').equals('running').sortBy('at')).filter((g) => !broken.has(g.id)).at(-1)
      if (!next || ac.signal.aborted) break
      try {
        await analyseGame(next.id, ac.signal)
      } catch (e) {
        if (ac.signal.aborted || e instanceof EngineDown || (e as Error).name === 'AbortError') throw e
        console.error('Partie lässt sich nicht auswerten', next.id, e)
        broken.add(next.id)
      }
      notify()
    }
  } catch (e) {
    if ((e as Error).name !== 'AbortError') console.error('Analyse unterbrochen', e)
  } finally {
    if (running === ac) running = null
    notify()
  }
}
/** Rechnet weiter, außer der Nutzer hat bewusst pausiert. */
export async function continueQueue(): Promise<void> {
  if (!(await db.kv.get('analysis:paused'))) void runQueue()
}
/** Merkt eine Partie vor und startet den Lauf. */
export async function queueGames(ids: string[]): Promise<void> {
  await db.games.where('id').anyOf(ids).modify((g) => {
    if (g.state === 'pending') g.state = 'running'
  })
  await db.kv.delete('analysis:paused')
  void runQueue()
}
export async function pauseAnalysis(): Promise<void> {
  await db.kv.put({ key: 'analysis:paused', value: true })
  running?.abort()
  running = null
  notify()
}
/** Hält den Lauf an, ohne sich eine Pause zu merken (beim Abmelden). */
export function stopAnalysis(): void {
  running?.abort()
  running = null
  notify()
}
export async function resumeAnalysis(): Promise<void> {
  await db.kv.delete('analysis:paused')
  void runQueue()
}
const UPGRADE_AFTER = 2500
/** Beim Start der App weitermachen, falls nicht bewusst pausiert. */
export async function autoResume(): Promise<void> {
  // Frisch geladene Partien warten nicht auf alte Auswertungen
  await continueQueue()
  // Erst die Startseite, dann das Aufräumen
  await new Promise((go) => setTimeout(go, UPGRADE_AFTER))
  await upgradeReports().catch((e) => console.error('Alte Auswertungen konnten nicht erneuert werden', e))
}
