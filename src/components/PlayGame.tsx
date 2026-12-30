import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, endState, posKey, START_FEN, tryMove, turnOf, uciOf, type Color, type Move, type Square } from '../lib/chess'
import { botMove } from '../lib/bot'
import { asRival, liveComment, rivalTalk, type LiveComment } from '../lib/comment'
import { logTime } from '../lib/days'
import { engine, type EngineResult } from '../lib/engine'
import { CLASS_INFO, forColor, negate, winPercent, type Score } from '../lib/eval'
import { explainGood, explainMistake, givesAway } from '../lib/explain'
import { checkers, promotionThreats, threatMoves } from '../lib/facts'
import { ownLevel } from '../lib/niveau'
import { addPremove, playPremove, withPremoves, type Premove } from '../lib/premove'
import { loadNames } from '../lib/opening-names'
import { saveSettings, useSettings } from '../lib/settings'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import { Board, type Arrow } from './Board'
import { useLinePlayer } from './LinePlayer'
import { CoachNote, CoachSays } from './Coach'
import { coachById, sayMove, type CoachId } from '../lib/coach'
import { EvalBar } from './EvalBar'
import { MoveStrip } from './Moves'
import { useKeys } from './useKeys'
import { Actions, BoardLayout, Button, Note, Panel, Toggle, type Tone, CloseButton } from './ui'

export type Result = '1-0' | '0-1' | '1/2-1/2'
export interface BookMove { san: string; why: string; mine: boolean }

interface Props {
  startFen: string
  initialMoves?: string[]
  myColor: Color
  level: number
  coach: boolean
  /** Dieser Coach ist der Gegner: Er kommentiert jeden Zug, zeigt Drohungen und gibt Tipps. */
  rival?: CoachId | null
  title: string
  /** Eröffnungstheorie: Züge je Stellung (Ernstfall-Modus) */
  book?: Map<string, BookMove[]>
  onBookMove?: (key: string, expected: BookMove[], played: string, ok: boolean) => void
  onProgress?: (moves: string[]) => void
  /** Wird genau einmal gerufen */
  onOver: (result: Result, moves: string[], reason: string) => void
  /** Bedienfeld nach dem Ende */
  after: React.ReactNode
  onExit: () => void
  /** Aufgabe und Hilfe zur Stellung auf dem Brett */
  hint?: React.ReactNode | ((fen: string, myTurn: boolean) => React.ReactNode)
  /** Felder, die auf dem Brett hervorgehoben sind */
  zone?: (fen: string) => Square[]
  /** Tipp oder „Rückgängig“ benutzt */
  onHelp?: () => void
  /** Nach so vielen eigenen Zügen gilt ein ausgeglichenes Endspiel als gehalten */
  drawAfter?: number
}

const EVEN: Score = { cp: 0, mate: null }
const threats = (fen: string, me: Color): Move[] => [...threatMoves(fen, me).map((w) => w.move), ...promotionThreats(fen, me)]

interface Warning { move: Move; said: LiveComment | null; text: string[]; reply: Move | null; pv: string[] }
type Help = { kind: 'droht'; moves: Move[] } | { kind: 'schach' } | { kind: 'tipp'; step: 1 | 2; move: Move; pv: string[] } | { kind: 'laden' }

export function PlayGame({ startFen, initialMoves = [], myColor, level, coach, rival = null, title, book, onBookMove, onProgress, onOver, after: ending, onExit, hint, zone, onHelp, drawAfter }: Props) {
  const [moves, setMoves] = useState<Move[]>(() => {
    const out: Move[] = []
    let f = startFen
    for (const s of initialMoves) {
      const m = tryMove(f, s)
      if (!m) break
      out.push(m)
      f = m.after
    }
    return out
  })
  const [resigned, setResigned] = useState(false)
  const [held, setHeld] = useState(false)
  const [confirmResign, setConfirmResign] = useState(false)
  const [pending, setPending] = useState<Move | null>(null)
  const [warning, setWarning] = useState<Warning | null>(null)
  const [bookNote, setBookNote] = useState<{ tone: 'good' | 'warn'; title: string; text: string } | null>(null)
  const [failed, setFailed] = useState(false)
  const [help, setHelp] = useState<Help | null>(null)
  /** Rückmeldung zu meinem letzten Zug, solange die Stellung danach auf dem Brett ist */
  const [mine, setMine] = useState<LiveComment | null>(null)
  /** Was der Coach zu seinem letzten Zug sagt */
  const [theirs, setTheirs] = useState<{ fen: string; text: string[] } | null>(null)
  /** Bewertung aus Sicht von Weiß und bester eigener Zug, für Balken und grünen Pfeil */
  const [now, setNow] = useState<{ fen: string; score: Score; best: string | null } | null>(null)
  const [options, setOptions] = useState(false)
  /** Nur zum Anschauen zurückgeblättert: so viele Halbzüge stehen auf dem Brett. null = die laufende Stellung */
  const [look, setLook] = useState<number | null>(null)
  const s = useSettings()
  const live = !!rival && !!s
  const names = useRef<Record<string, unknown>>({})
  useEffect(() => { if (rival) void loadNames().then((n) => { names.current = n }, () => {}) }, [rival])
  const reported = useRef(false)
  /** Meine Spielstärke: danach richtet sich, was als Fehler zählt */
  const ownElo = useRef(500)
  useEffect(() => { void ownLevel().then((x) => { ownElo.current = x }) }, [])
  const turnStart = useRef(performance.now())
  /** Bewertung (meine Sicht) nach meinem letzten Zug */
  const after = useRef<{ fen: string; score: Score } | null>(null)
  const pre = useRef<{ fen: string; p: Promise<EngineResult> } | null>(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    return () => {
      alive.current = false
    }
  }, [])

  const fen = moves.at(-1)?.after ?? startFen
  const last = moves.at(-1) ?? null
  const chess = useMemo(() => {
    const c = new Chess(startFen)
    for (const m of moves) c.move(m.san)
    return c
  }, [moves, startFen])
  const end = useMemo(() => (held ? { over: true, result: '1/2-1/2' as const, reason: 'Remis gehalten' } : endState(chess)), [chess, held])
  const over = resigned || end.over
  const myTurn = !over && turnOf(fen) === myColor
  /** Für alles, was noch rechnet: Gilt die Antwort noch? */
  const state = useRef({ over, fen })
  state.current = { over, fen }
  const bookHere = book?.get(posKey(fen))

  /** Vorgezogene Züge, der nächste zuerst */
  const [queue, setQueue] = useState<Premove[]>([])
  const waiting = !over && !warning && look === null && (!!pending || !myTurn)
  const player = useLinePlayer(myColor, warning)
  const [helpFen, setHelpFen] = useState(fen)
  if (helpFen !== fen) {
    setHelpFen(fen)
    setHelp(null)
  }

  const push = (m: Move) => {
    const next = [...moves, m]
    setMoves(next)
    onProgress?.(next.map((x) => x.san))
  }

  // Gegner zieht
  useEffect(() => {
    if (over || myTurn) return
    const ac = new AbortController()
    const t = setTimeout(async () => {
      try {
        const options = book?.get(posKey(fen))?.filter((b) => !b.mine) ?? []
        // Meistens Theorie in wechselnden Varianten, manchmal eine Abweichung.
        const fromBook = options.length && Math.random() < 0.85 ? options[Math.floor(Math.random() * options.length)]!.san : null
        const mv = fromBook ?? (await botMove(fen, level, last, { signal: ac.signal }))
        const m = mv ? tryMove(fen, mv) : null
        if (!m || ac.signal.aborted) return
        play(m.captured ? 'capture' : 'move')
        turnStart.current = performance.now()
        push(m)
      } catch (e) {
        if ((e as Error).name !== 'AbortError' && alive.current) setFailed(true)
      }
    }, 450)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [fen, over, myTurn])

  // Remis-Endspiel: nach genug Zügen prüft Stockfish, ob es wirklich hält
  useEffect(() => {
    if (!drawAfter || over || !myTurn || moves.length < drawAfter * 2) return
    const ac = new AbortController()
    engine.analyse({ fen, nodes: 400_000, signal: ac.signal }).then((r) => {
      const l = r.lines[0]
      if (l && l.mate === null && Math.abs(l.cp ?? 0) < 60) setHeld(true)
    }).catch(() => {})
    return () => ac.abort()
  }, [fen, myTurn, over, drawAfter])

  // Coach rechnet schon, während ich überlege
  useEffect(() => {
    if ((!coach && !rival) || !myTurn) return
    const p = engine.analyse({ fen, nodes: 200_000 })
    pre.current = { fen, p }
    p.then((r) => {
      const l = r.lines[0]
      if (!alive.current || !rival || !l) return
      const m = moves.at(-1)
      // Wie viel hat mir der Zug des Coaches gebracht? Verglichen mit der Rechnung nach meinem Zug.
      const gain = m && after.current?.fen === m.before ? winPercent(l) - winPercent(after.current.score) : null
      setNow({ fen, score: forColor(l, myColor), best: r.best })
      if (m && m.color !== myColor) setTheirs({ fen, text: rivalTalk(m, myColor, gain) })
    }).catch(() => {})
  }, [fen, myTurn, coach, rival])

  useEffect(() => {
    if (!over || reported.current) return
    reported.current = true
    const result: Result = resigned ? (myColor === 'w' ? '0-1' : '1-0') : (end.result as Result)
    onOver(result, moves.map((m) => m.san), resigned ? 'Aufgegeben' : end.reason)
  }, [over])

  const accept = (m: Move, said: LiveComment | null = null) => {
    setMine(said)
    if (after.current?.fen === m.after) setNow({ fen: m.after, score: forColor(after.current.score, myColor), best: null })
    const expected = bookHere?.filter((b) => b.mine) ?? []
    if (expected.length) {
      const hit = expected.find((b) => b.san === m.san)
      onBookMove?.(posKey(fen), expected, m.san, !!hit)
      setBookNote(hit ? { tone: 'good', title: `Gelernter Zug: ${moveWords(m)}`, text: hit.why } : { tone: 'warn', title: `Gelernt hast du: ${moveWords(tryMove(fen, expected[0]!.san)!)}`, text: expected[0]!.why })
    } else if (book && bookNote?.title !== 'Ab hier spielst du selbst') setBookNote({ tone: 'good', title: 'Ab hier spielst du selbst', text: 'Die gelernte Theorie ist zu Ende. Denk an die drei Fragen vor jedem Zug.' })
    void logTime(performance.now() - turnStart.current)
    setPending(null)
    setWarning(null)
    push(m)
  }

  /** Beendet dieser Zug die Partie unentschieden? Dann der Grund. */
  const endsInDraw = (m: Move) => {
    const c = new Chess(startFen)
    for (const x of [...moves, m]) c.move(x.san)
    const e = endState(c)
    return e.result === '1/2-1/2' ? e.reason : null
  }

  const onMove = async (m: Move) => {
    if ((!coach && !rival) || m.san.endsWith('#') || bookHere?.some((b) => b.mine && b.san === m.san)) return accept(m)
    setPending(m)
    let said: LiveComment | null = null
    const draw = endsInDraw(m)
    try {
      const before = await (pre.current?.fen === fen ? pre.current.p : engine.analyse({ fen, nodes: 200_000 }))
      if (draw) {
        after.current = { fen: m.after, score: EVEN }
        if (!alive.current || state.current.over) return
        if (coach && before.lines[0] && winPercent(before.lines[0]) >= 65) {
          setQueue([])
          setWarning({ move: m, said, text: [draw === 'Patt' ? `Danach ${rival ? 'habe ich' : 'hat der Gegner'} keinen erlaubten Zug mehr und ${rival ? 'stehe' : 'steht'} nicht im Schach. Das heißt Patt, und die Partie ist unentschieden.` : `Danach ist die Partie sofort unentschieden: ${draw}.`, 'Du stehst besser und kannst noch gewinnen.'], reply: null, pv: [] })
          play('bad')
          return
        }
        return accept(m)
      }
      const reply = await engine.analyse({ fen: m.after, nodes: 200_000 })
      if (!alive.current || state.current.over) return // inzwischen aufgegeben
      const b: Score | undefined = before.lines[0]
      const a: Score | undefined = reply.lines[0] && negate(reply.lines[0])
      if (a) after.current = { fen: m.after, score: a }
      const theory = startFen === START_FEN && moves.length < 40 && posKey(m.after) in names.current
      if (rival && a && b) said = liveComment(m, before.best, b, a, before.lines[0]!.pv, reply.lines[0]!.pv, theory, ownElo.current, last)
      // Nur echte Patzer melden, nicht jede Ungenauigkeit.
      if (coach && a && b && uciOf(m) !== before.best && (winPercent(b) - winPercent(a) >= 15 || givesAway(m, b, a, reply.lines[0]!.pv))) {
        const ex = explainMistake({ fen, played: uciOf(m), bestPv: [], compare: before.lines[0]!.pv, replyPv: reply.lines[0]!.pv, before: b, after: a })
        setQueue([])
        setWarning({ move: m, said, text: rival ? asRival(ex.text) : ex.text, reply: tryMove(m.after, reply.lines[0]!.pv[0]!), pv: reply.lines[0]!.pv })
        play('bad')
        return
      }
    } catch {
      if (!alive.current || state.current.over) return // Coach ist nur eine Hilfe – ohne ihn geht die Partie weiter
    }
    accept(m, said)
  }

  // Bin ich am Zug, wird der vorgezogene Zug sofort gespielt. Geht er nicht mehr, verfallen alle.
  useEffect(() => {
    if (!queue.length || pending || (!over && !myTurn)) return
    const m = over ? null : playPremove(fen, queue[0]!)
    if (!m) return setQueue([])
    play(m.captured ? 'capture' : 'move')
    setLook(null)
    setQueue(queue.slice(1))
    void onMove(m)
  }, [fen, over, myTurn, pending, queue])

  /** Erst nur die Figur zeigen, beim zweiten Mal den Zug mit Begründung. */
  const tip = async () => {
    onHelp?.()
    if (help?.kind === 'tipp') return setHelp({ ...help, step: 2 })
    setHelp({ kind: 'laden' })
    try {
      const r = await (pre.current?.fen === fen ? pre.current.p : engine.analyse({ fen, nodes: 200_000 }))
      const m = r.best ? tryMove(fen, r.best) : null
      if (alive.current && state.current.fen === fen) setHelp(m ? { kind: 'tipp', step: 1, move: m, pv: r.lines[0]?.pv ?? [] } : null)
    } catch {
      if (alive.current) setHelp(null)
    }
  }

  // Zurückschauen ändert nichts an der Partie, der Gegner zieht dabei weiter
  const lookAt = (n: number) => { if (!pending && !warning) setLook(n >= moves.length ? null : Math.max(0, n)) }
  const at = look ?? moves.length
  const past = look === null ? null : (moves[look - 1] ?? null)
  useKeys({ ArrowLeft: at > 0 ? () => lookAt(at - 1) : undefined, ArrowRight: look !== null ? () => lookAt(at + 1) : undefined })

  const undo = () => {
    onHelp?.()
    let n = moves.length - 1
    while (n > 0 && turnOf(moves[n - 1]!.after) !== myColor) n--
    const next = moves.slice(0, Math.max(0, n))
    if (next.length === 0 && turnOf(startFen) !== myColor) return
    setMoves(next)
    setMine(null)
    setTheirs(null)
    setBookNote(null)
    onProgress?.(next.map((x) => x.san))
  }

  const shown = pending ?? last
  const premarks = useMemo(() => (queue.length ? Object.fromEntries(queue.flatMap((p) => [[p.from, 'pre' as const], [p.to, 'pre' as const]])) : undefined), [queue])
  const tipFrom = help?.kind === 'tipp' && help.step === 1 ? help.move.from : null
  const marks = useMemo(() => (tipFrom || (zone && !over) ? { ...(zone && !over ? Object.fromEntries(zone(fen).map((x) => [x, 'zone' as const])) : {}), ...(tipFrom ? { [tipFrom]: 'hint' as const } : {}) } : undefined), [tipFrom, zone, fen, over])
  const won = over && (resigned ? false : end.result === (myColor === 'w' ? '1-0' : '0-1'))
  const arrows: Arrow[] = warning?.reply
    ? [{ from: warning.reply.from, to: warning.reply.to, color: 'red' }]
    : help?.kind === 'schach' ? checkers(fen, myColor).map((x) => ({ ...x, color: 'red' as const }))
    : help?.kind === 'droht' ? help.moves.map((m) => ({ from: m.from, to: m.to, color: 'red' as const }))
    : help?.kind === 'tipp' ? (help.step === 2 ? [{ from: help.move.from, to: help.move.to, color: 'green' }] : [])
    : live && myTurn && !pending ? [
        ...(s.liveThreats ? threats(fen, myColor).map((m) => ({ from: m.from, to: m.to, color: 'red' as const })) : []),
        ...(s.liveTips && now?.fen === fen && now.best ? [{ from: now.best.slice(0, 2), to: now.best.slice(2, 4), color: 'green' as const }] : []),
      ] : []
  const name = rival ? coachById(rival).name : 'Computer'
  const draw = over && !resigned && end.result === '1/2-1/2'
  return (
    <BoardLayout
      top={
        <>
          <CloseButton label="Partie verlassen" onClick={onExit} />
          <p className="flex-1 font-semibold">{title}</p>
          {queue.length > 0 ? <button type="button" className="-my-2 min-h-11 whitespace-nowrap rounded-lg px-2 text-sm font-semibold hover:bg-sunken" aria-label={`${queue.length === 1 ? '1 Zug' : `${queue.length} Züge`} vorgezogen, zurücknehmen`} onClick={() => setQueue([])}>{queue.length} vorgezogen<span aria-hidden> ✕</span></button> : <span className="text-sm text-muted">{over ? 'Partie zu Ende' : warning ? 'Du entscheidest' : pending ? 'Coach prüft …' : myTurn ? 'Du bist am Zug' : `${name} denkt …`}</span>}
          {live && (
            <Button variant="ghost" className="!px-2" aria-label="Hilfen einstellen" aria-expanded={options} onClick={() => setOptions(!options)}>
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5" /></svg>
            </Button>
          )}
        </>
      }
      task={live && s.liveBar ? <div className={look !== null ? 'invisible' : ''}><EvalBar score={draw ? EVEN : now?.score ?? null} /></div> : undefined}
      board={look !== null ? <Board fen={past?.after ?? startFen} orientation={myColor} lastMove={past ? [past.from, past.to] : null} /> : <Board badge={live && s.liveFeedback && mine && !pending && last === mine.move ? { square: mine.move.to, cls: mine.cls } : undefined} fen={withPremoves(pending ? pending.after : fen, queue)} orientation={myColor} movable={waiting || (myTurn && !pending && !queue.length) ? myColor : null} onPremove={waiting ? (from, to) => setQueue((q) => addPremove(pending ? pending.after : fen, q, { from, to })) : undefined} onPremoveCancel={queue.length ? () => setQueue([]) : undefined} lastMove={shown ? [shown.from, shown.to] : null} onMove={onMove} arrows={arrows} marks={premarks ?? marks} {...player.board} />}
    >
      {moves.length > 0 && !warning && <MoveStrip moves={moves} ply={at} onSelect={lookAt} />}
      {look !== null && <p className="text-muted">{past ? `${past.color === myColor ? 'Du' : 'Gegner'}: ${moveWords(past)}` : 'So fing es an.'}</p>}
      {/* Beim Zurückschauen nur unsichtbar: Sonst würde der Coach danach alles noch einmal sagen. */}
      <div className={look !== null ? 'invisible absolute h-0 overflow-hidden' : 'contents'}>
      {live && options && (
        <Panel title="Hilfen beim Spielen">
          <Toggle label="Rückmeldung zu jedem Zug" checked={s.liveFeedback} onChange={(liveFeedback) => void saveSettings({ liveFeedback })} />
          <Toggle label="Balken: Wer steht besser?" checked={s.liveBar} onChange={(liveBar) => void saveSettings({ liveBar })} />
          <Toggle label="Drohungen zeigen" hint="Rote Pfeile: Das könnte der Gegner schlagen." checked={s.liveThreats} onChange={(liveThreats) => void saveSettings({ liveThreats })} />
          <Toggle label="Vorschläge zeigen" hint="Grüner Pfeil: der beste Zug. Damit lernst du weniger als mit „Tipp“." checked={s.liveTips} onChange={(liveTips) => void saveSettings({ liveTips })} />
        </Panel>
      )}
      {warning && (
        <CoachNote
          tone="warn"
          title={`Vorsicht: ${moveWords(warning.move)}`}
          line="warnung"
          seed={warning.move.san}
        >
          {warning.reply && <p><b>{rival ? 'Stark dagegen ist' : 'Der Gegner antwortet'}:</b> {moveWords(warning.reply)} (roter Pfeil)</p>}
          {warning.text.map((t) => <p key={t}>{t}</p>)}
        </CoachNote>
      )}
      {player.panel}
      {failed && !over && <Note tone="warn" title="Stockfish antwortet nicht">Verlasse die Partie und öffne sie wieder. Dein Stand ist gespeichert.</Note>}
      {over && <CoachNote tone={won ? 'good' : draw ? 'info' : 'bad'} title={won ? 'Gewonnen' : draw ? 'Unentschieden' : 'Verloren'} line={rival ? null : won ? 'gewonnen' : draw ? 'remis' : 'verloren'} seed={moves.length}>{rival && <p>{won ? 'Du hast mich besiegt. Gut gespielt.' : draw ? 'Diesmal hat keiner gewonnen.' : 'Diesmal habe ich gewonnen.'}</p>}<p>{resigned ? 'Du hast aufgegeben.' : `${end.reason}.`}</p></CoachNote>}
      {over && ending}
      {/* Bei einer Warnung nur unsichtbar: Sonst würde der Coach danach den vorigen Zug noch einmal loben. */}
      {!over && (
        <div className={warning ? 'invisible absolute h-0 overflow-hidden' : 'contents'}>
          {typeof hint === 'function' ? hint(fen, myTurn && !pending) : hint}
          {live && !help && !player.active && (
            moves.length === 0 || (!mine && !theirs && myTurn) ? (
              <CoachSays line={null} seed={startFen}><p className="font-bold">{turnOf(startFen) === myColor && !moves.length ? 'Los geht es. Du fängst an.' : moves.length < 2 && !initialMoves.length && turnOf(startFen) !== myColor ? 'Los geht es. Ich fange an.' : 'Weiter geht es. Du bist am Zug.'}</p></CoachSays>
            ) : (s.liveFeedback || (theirs?.fen === fen && theirs.text.length > 0)) && (
              <CoachNote
                tone={mine && s.liveFeedback ? ({ top: 'good', good: 'good', warn: 'warn', bad: 'bad', muted: 'info' } as const)[CLASS_INFO[mine.cls].tone] as Tone : 'info'}
                icon={mine && s.liveFeedback ? CLASS_INFO[mine.cls].mark : undefined}
                title={mine && s.liveFeedback ? `Du: ${moveWords(mine.move)}` : last && last.color !== myColor ? `Ich: ${moveWords(last)}` : name}
                line={mine && s.liveFeedback ? sayMove(mine.cls, true) : null}
                seed={mine ? mine.move.after : ''}
              >
                {mine && s.liveFeedback && <><p>{mine.verdict}</p>{mine.why.map((t) => <p key={t}>{t}</p>)}</>}
                {mine && s.liveFeedback && last && last.color !== myColor && <p className="border-t border-line pt-1.5"><b>Ich: {moveWords(last)}</b></p>}
                {theirs?.fen === fen && theirs.text.map((t) => <p key={t}>{t}</p>)}
              </CoachNote>
            )
          )}
          {book && !bookNote && !moves.some((m) => m.color === myColor) && <p className="text-muted">Spiele die Eröffnung, wie du sie gelernt hast.</p>}
          {bookNote && <Note tone={bookNote.tone} title={bookNote.title}><p>{bookNote.text}</p></Note>}
          {help?.kind === 'laden' && <p className="text-muted">Ich suche einen guten Zug …</p>}
          {help?.kind === 'schach' && <Note tone="warn" title="Du stehst im Schach"><p>Darum musst du dich zuerst kümmern: Zieh den König weg, stell etwas dazwischen oder schlag die Figur, die Schach gibt (roter Pfeil).</p></Note>}
          {help?.kind === 'droht' && (
            <Note tone={help.moves.length ? 'warn' : 'good'} title={help.moves.length ? 'Das droht der Gegner' : 'Der Gegner droht gerade nichts Direktes'}>
              {help.moves.map((m) => <p key={uciOf(m)}>{moveWords(m)}</p>)}
              {!help.moves.length && <p>Er kann nichts mit Gewinn schlagen, nicht sofort mattsetzen und keinen Bauern zur Dame machen.</p>}
            </Note>
          )}
          {help?.kind === 'tipp' && (
            <CoachNote tone="info" title={help.step === 1 ? 'Tipp' : moveWords(help.move)}>
              {help.step === 2 && <p>Das ist mein Vorschlag.</p>}
              {help.step === 1 ? <p>Diese Figur kann etwas Gutes. Findest du den Zug selbst?</p> : explainGood(fen, help.pv).map((t) => <p key={t}>{t}</p>)}
            </CoachNote>
          )}
        </div>
      )}
      </div>
      {look !== null && <Actions><Button variant="primary" onClick={() => setLook(null)}>{over ? 'Zur Schlussstellung' : 'Zurück zur Partie'}</Button></Actions>}
      {warning && (
        <Actions>
          {/* Kurz, damit alles in eine Zeile passt: Sonst verdecken die Knöpfe am Handy die Begründung */}
          <Button variant="primary" aria-label="Anderen Zug suchen" className="px-2!" onClick={() => { setPending(null); setWarning(null) }}>Anderen Zug</Button>
          {!player.active && warning.pv.length > 1 && <Button className="px-2!" onClick={() => player.start({ title: 'Das würde passieren', fen: warning.move.after, moves: warning.pv })}>▶ Zeigen</Button>}
          <Button aria-label="Trotzdem spielen" className="px-2!" onClick={() => accept(warning.move, warning.said)}>Trotzdem</Button>
        </Actions>
      )}
      {look === null && !over && !warning && (
          <Actions>
            {!(help?.kind === 'tipp' && help.step === 2) && <Button className="px-3!" disabled={!myTurn || !!pending || help?.kind === 'laden'} onClick={() => void tip()}>{help?.kind === 'tipp' ? 'Zug zeigen' : 'Tipp'}</Button>}
            {!onHelp && !(live && s.liveThreats) && <Button className="px-3!" disabled={!myTurn || !!pending} onClick={() => setHelp(chess.isCheck() ? { kind: 'schach' } : { kind: 'droht', moves: threats(fen, myColor) })}>Was droht?</Button>}
            <Button className="px-3!" disabled={!myTurn || moves.length < 2 || !!pending} onClick={undo}>Rückgängig</Button>
            {confirmResign ? (
              <>
                <Button variant="danger" onClick={() => { setPending(null); setResigned(true) }}>Wirklich aufgeben</Button>
                <Button onClick={() => setConfirmResign(false)}>Weiterspielen</Button>
              </>
            ) : (
              <Button className="px-3!" onClick={() => setConfirmResign(true)}>Aufgeben</Button>
            )}
          </Actions>
      )}
    </BoardLayout>
  )
}
