import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, endState, posKey, tryMove, turnOf, uciOf, type Color, type Move } from '../lib/chess'
import { botMove } from '../lib/bot'
import { logTime } from '../lib/days'
import { engine, type EngineResult } from '../lib/engine'
import { negate, winPercent, type Score } from '../lib/eval'
import { explainGood, explainMistake } from '../lib/explain'
import { threatMoves } from '../lib/facts'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import { Board, type Arrow } from './Board'
import { useLinePlayer } from './LinePlayer'
import { CoachNote } from './Coach'
import { MoveIcon } from './Moves'
import { BoardLayout, Button, Note } from './ui'

export type Result = '1-0' | '0-1' | '1/2-1/2'
export interface BookMove { san: string; why: string; mine: boolean }

interface Props {
  startFen: string
  initialMoves?: string[]
  myColor: Color
  level: number
  coach: boolean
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
  hint?: React.ReactNode
  canUndo?: boolean
  /** Nach so vielen eigenen Zügen gilt ein ausgeglichenes Endspiel als gehalten */
  drawAfter?: number
}

interface Warning { move: Move; text: string[]; reply: Move | null; pv: string[] }
type Help = { kind: 'droht'; moves: Move[] } | { kind: 'tipp'; step: 1 | 2; move: Move; pv: string[] } | { kind: 'laden' }

export function PlayGame({ startFen, initialMoves = [], myColor, level, coach, title, book, onBookMove, onProgress, onOver, after, onExit, hint, canUndo = true, drawAfter }: Props) {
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
  const reported = useRef(false)
  const turnStart = useRef(performance.now())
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
  const bookHere = book?.get(posKey(fen))
  const inBook = !!bookHere?.length

  const player = useLinePlayer(myColor, warning)
  useEffect(() => setHelp(null), [fen])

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
    if (!coach || !myTurn) return
    const p = engine.analyse({ fen, nodes: 200_000 })
    p.catch(() => {})
    pre.current = { fen, p }
  }, [fen, myTurn, coach])

  useEffect(() => {
    if (!over || reported.current) return
    reported.current = true
    const result: Result = resigned ? (myColor === 'w' ? '0-1' : '1-0') : (end.result as Result)
    onOver(result, moves.map((m) => m.san), resigned ? 'Aufgegeben' : end.reason)
  }, [over])

  const accept = (m: Move) => {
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

  const onMove = async (m: Move) => {
    if (!coach || m.san.endsWith('#') || bookHere?.some((b) => b.mine && b.san === m.san)) return accept(m)
    setPending(m)
    try {
      const before = await (pre.current?.fen === fen ? pre.current.p : engine.analyse({ fen, nodes: 200_000 }))
      const reply = await engine.analyse({ fen: m.after, nodes: 200_000 })
      if (!alive.current) return
      const b: Score | undefined = before.lines[0]
      const a: Score | undefined = reply.lines[0] && negate(reply.lines[0])
      // Nur echte Patzer melden, nicht jede Ungenauigkeit.
      if (a && b && winPercent(b) - winPercent(a) >= 15 && uciOf(m) !== before.best) {
        const ex = explainMistake({ fen, played: uciOf(m), bestPv: [], replyPv: reply.lines[0]!.pv, before: b, after: a })
        setWarning({ move: m, text: ex.text, reply: tryMove(m.after, reply.lines[0]!.pv[0]!), pv: reply.lines[0]!.pv })
        play('bad')
        return
      }
    } catch {
      if (!alive.current) return // Coach ist nur eine Hilfe – ohne ihn geht die Partie weiter
    }
    accept(m)
  }

  /** Erst nur die Figur zeigen, beim zweiten Mal den Zug mit Begründung. */
  const tip = async () => {
    if (help?.kind === 'tipp') return setHelp({ ...help, step: 2 })
    setHelp({ kind: 'laden' })
    try {
      const r = await (pre.current?.fen === fen ? pre.current.p : engine.analyse({ fen, nodes: 200_000 }))
      const m = r.best ? tryMove(fen, r.best) : null
      if (alive.current) setHelp(m ? { kind: 'tipp', step: 1, move: m, pv: r.lines[0]?.pv ?? [] } : null)
    } catch {
      if (alive.current) setHelp(null)
    }
  }

  const undo = () => {
    let n = moves.length - 1
    while (n > 0 && turnOf(moves[n - 1]!.after) !== myColor) n--
    const next = moves.slice(0, Math.max(0, n))
    if (next.length === 0 && turnOf(startFen) !== myColor) return
    setMoves(next)
    setBookNote(null)
    onProgress?.(next.map((x) => x.san))
  }

  const shown = pending ?? last
  const won = over && (resigned ? false : end.result === (myColor === 'w' ? '1-0' : '0-1'))
  const arrows: Arrow[] = warning?.reply
    ? [{ from: warning.reply.from, to: warning.reply.to, color: 'red' }]
    : help?.kind === 'droht' ? help.moves.map((m) => ({ from: m.from, to: m.to, color: 'red' as const }))
    : help?.kind === 'tipp' && help.step === 2 ? [{ from: help.move.from, to: help.move.to, color: 'green' }] : []
  const draw = over && !resigned && end.result === '1/2-1/2'
  return (
    <BoardLayout
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Partie verlassen" onClick={onExit}>✕</Button>
          <p className="flex-1 font-semibold">{title}</p>
          <span className="text-sm text-muted">{over ? 'Partie zu Ende' : pending ? 'Coach prüft …' : myTurn ? 'Du bist am Zug' : 'Computer denkt …'}</span>
        </>
      }
      board={<Board fen={pending ? pending.after : fen} orientation={myColor} movable={myTurn && !pending ? myColor : null} lastMove={shown ? [shown.from, shown.to] : null} onMove={onMove} arrows={arrows} marks={help?.kind === 'tipp' && help.step === 1 ? { [help.move.from]: 'hint' } : undefined} {...player.board} />}
    >
      {warning && (
        <CoachNote
          tone="warn"
          title={`Moment, das ist gefährlich: ${moveWords(warning.move)}`}
          line="warnung"
          seed={warning.move.san}
          actions={
            <div className="flex flex-wrap gap-2 pt-2">
              <Button variant="primary" onClick={() => { setPending(null); setWarning(null) }}>Anderen Zug suchen</Button>
              {!player.active && warning.pv.length > 1 && <Button onClick={() => player.start({ title: 'Das würde passieren', fen: warning.move.after, moves: warning.pv })}>▶ Zeigen</Button>}
              <Button onClick={() => accept(warning.move)}>Trotzdem spielen</Button>
            </div>
          }
        >
          {warning.reply && <p><b>Der Gegner antwortet:</b> {moveWords(warning.reply)} (roter Pfeil)</p>}
          {warning.text.map((t) => <p key={t}>{t}</p>)}
        </CoachNote>
      )}
      {player.panel}
      {failed && !over && <Note tone="warn" title="Stockfish antwortet nicht">Verlasse die Partie und öffne sie wieder. Dein Stand ist gespeichert.</Note>}
      {over && <CoachNote tone={won ? 'good' : draw ? 'info' : 'bad'} title={won ? 'Gewonnen' : draw ? 'Unentschieden' : 'Verloren'} line={won ? 'gewonnen' : draw ? 'remis' : 'verloren'} seed={moves.length}><p>{resigned ? 'Du hast aufgegeben.' : `${end.reason}.`}</p></CoachNote>}
      {over && after}
      {!over && !warning && (
        <>
          {hint}
          {book && !inBook && !bookNote && moves.length === 0 && <p className="text-muted">Spiele die Eröffnung, wie du sie gelernt hast.</p>}
          {bookNote && <Note tone={bookNote.tone} title={bookNote.title}><p>{bookNote.text}</p></Note>}
          {help?.kind === 'laden' && <p className="text-muted">Ich suche einen guten Zug …</p>}
          {help?.kind === 'droht' && (
            <Note tone={help.moves.length ? 'warn' : 'good'} title={help.moves.length ? 'Das droht der Gegner' : 'Der Gegner droht gerade nichts Direktes'}>
              {help.moves.map((m) => <p key={uciOf(m)}>{moveWords(m)}</p>)}
              {!help.moves.length && <p>Er kann nichts mit Gewinn schlagen und nicht sofort mattsetzen.</p>}
            </Note>
          )}
          {help?.kind === 'tipp' && (
            <CoachNote tone="info" title={help.step === 1 ? 'Diese Figur kann etwas Gutes' : moveWords(help.move)}>
              {help.step === 1 ? <p>Findest du den Zug selbst?</p> : explainGood(fen, help.pv).map((t) => <p key={t}>{t}</p>)}
            </CoachNote>
          )}
          <div className="flex flex-wrap gap-2">
            {canUndo && !(help?.kind === 'tipp' && help.step === 2) && <Button disabled={!myTurn || !!pending || help?.kind === 'laden'} onClick={() => void tip()}>{help?.kind === 'tipp' ? 'Zug zeigen' : 'Tipp'}</Button>}
            {canUndo && <Button disabled={!myTurn || !!pending} onClick={() => setHelp({ kind: 'droht', moves: threatMoves(fen, myColor).map((w) => w.move) })}>Was droht?</Button>}
            {canUndo && <Button disabled={!myTurn || moves.length < 2 || !!pending} onClick={undo}>Zug zurück</Button>}
            {confirmResign ? (
              <>
                <Button variant="danger" onClick={() => setResigned(true)}>Wirklich aufgeben</Button>
                <Button onClick={() => setConfirmResign(false)}>Weiterspielen</Button>
              </>
            ) : (
              <Button variant="ghost" onClick={() => setConfirmResign(true)}>Aufgeben</Button>
            )}
          </div>
        </>
      )}
      {moves.length > 0 && (
        <p className="flex flex-wrap gap-x-2 text-sm leading-relaxed text-muted" aria-label="Zugliste">
          {moves.map((m, i) => <span key={i} className="inline-flex items-center gap-1">{(m.color === 'w' || i === 0) && `${m.before.split(' ')[5]}. `}<MoveIcon m={m} /></span>)}
        </p>
      )}
    </BoardLayout>
  )
}
