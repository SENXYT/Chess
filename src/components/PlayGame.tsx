import { useEffect, useMemo, useRef, useState } from 'react'
import { Chess, endState, formatLine, posKey, toGerman, tryMove, turnOf, uciOf, type Color, type Move } from '../lib/chess'
import { botMove } from '../lib/bot'
import { logTime } from '../lib/days'
import { engine, type EngineResult } from '../lib/engine'
import { negate, winPercent, type Score } from '../lib/eval'
import { explainMistake } from '../lib/explain'
import { play } from '../lib/sound'
import { Board } from './Board'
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

interface Warning { move: Move; text: string[]; reply: string }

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
      setBookNote(hit ? { tone: 'good', title: `${toGerman(m.san)}: Repertoire`, text: hit.why } : { tone: 'warn', title: `Im Repertoire steht ${toGerman(expected[0]!.san)}`, text: expected[0]!.why })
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
        setWarning({ move: m, text: ex.text, reply: formatLine(m.after, reply.lines[0]!.pv, 3) })
        play('bad')
        return
      }
    } catch {
      if (!alive.current) return // Coach ist nur eine Hilfe – ohne ihn geht die Partie weiter
    }
    accept(m)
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
      board={<Board fen={pending ? pending.after : fen} orientation={myColor} movable={myTurn && !pending ? myColor : null} lastMove={shown ? [shown.from, shown.to] : null} onMove={(m) => void onMove(m)} />}
    >
      {warning && (
        <Note tone="warn" title={`Moment: ${toGerman(warning.move.san)} ist ein Patzer`}>
          {warning.text.length ? warning.text.map((t) => <p key={t}>{t}</p>) : <p>Der Gegner antwortet stark mit {warning.reply}.</p>}
          <div className="flex flex-wrap gap-2 pt-2">
            <Button variant="primary" onClick={() => { setPending(null); setWarning(null) }}>Anderen Zug suchen</Button>
            <Button onClick={() => accept(warning.move)}>Trotzdem spielen</Button>
          </div>
        </Note>
      )}
      {failed && !over && <Note tone="warn" title="Stockfish antwortet nicht">Verlasse die Partie und öffne sie wieder. Dein Stand ist gespeichert.</Note>}
      {over && <Note tone={won ? 'good' : draw ? 'info' : 'bad'} title={won ? 'Gewonnen' : draw ? 'Unentschieden' : 'Verloren'}><p>{resigned ? 'Du hast aufgegeben.' : `${end.reason}.`}</p></Note>}
      {over && after}
      {!over && !warning && (
        <>
          {hint}
          {book && !inBook && !bookNote && moves.length === 0 && <p className="text-muted">Spiele die Eröffnung, wie du sie gelernt hast.</p>}
          {bookNote && <Note tone={bookNote.tone} title={bookNote.title}><p>{bookNote.text}</p></Note>}
          <div className="flex flex-wrap gap-2">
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
      {moves.length > 0 && <p className="text-sm leading-relaxed text-muted" aria-label="Zugliste">{formatLine(startFen, moves.map((m) => m.san))}</p>}
    </BoardLayout>
  )
}
