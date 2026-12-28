import { useEffect, useRef, useState, type ReactNode } from 'react'
import { START_FEN, tryMove, playMoves, type Move } from '../lib/chess'
import { db } from '../lib/db'
import { logTime } from '../lib/days'
import { judgeMove, type Verdict } from '../lib/judge'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import { answerCard, ensureCard } from '../lib/srs'
import type { DrillItem } from '../lib/repertoire'
import { Board } from './Board'
import { CoachNote } from './Coach'
import { moveSide, Task } from './Task'
import { Bar, BoardLayout, Button, Note } from './ui'
import type { RunSummary } from './PuzzleRun'
import { useKeys } from './useKeys'
import { useLinePlayer } from './LinePlayer'

type Feedback = { kind: 'right' } | { kind: 'wrong'; move: Move | null; verdict?: Verdict } | { kind: 'other'; move: Move; text: string } | { kind: 'checking' } | null

type Others = (key: string, color: string) => { san: string; name: string }[]

/** Fragt einzelne Stellungen ab. Fehler werden in derselben Einheit noch einmal gefragt. */
export function OpeningDrill({ items, others, title, onDone, onExit }: { items: DrillItem[]; others: Others; title: string; onDone: (s: RunSummary) => void; onExit: () => void }) {
  const [queue, setQueue] = useState(() => items.map((it) => ({ it, again: false })))
  const [i, setI] = useState(0)
  const solved = useRef(0)
  const results = useRef(new Map<DrillItem, boolean>())
  const cur = queue[i]!
  const { it } = cur

  const next = () => {
    if (i + 1 < queue.length) setI(i + 1)
    else {
      const per = new Map<string, { correct: number; total: number }>()
      for (const q of queue) if (!q.again) per.set(q.it.openingId, { correct: 0, total: 0 })
      for (const [q, ok] of results.current) {
        const r = per.get(q.openingId)!
        r.total++
        if (ok) r.correct++
      }
      void db.openingResults.bulkAdd([...per].map(([openingId, r]) => ({ at: Date.now(), openingId, ...r, mode: 'drill' as const })))
      onDone({ solved: solved.current, total: items.length })
    }
  }

  const grade = async (ok: boolean, ms: number) => {
    if (cur.again || results.current.has(it)) return
    results.current.set(it, ok)
    if (ok) solved.current++
    else setQueue((q) => [...q, { it, again: true }])
    const payload = { opening: { color: it.color, openingId: it.openingId, key: it.key, san: it.san } }
    // Ohne Karte: eine Variante, die man laut eigener Angabe schon kann. Stimmt das, kommt sie erst spät wieder.
    if (!(await answerCard(it.id, ok ? 'good' : 'again'))) await ensureCard(it.id, 'opening', payload, ok ? 'easy' : 'again')
    await logTime(ms)
  }

  return (
    <DrillCard
      key={i}
      it={it}
      again={cur.again}
      others={others}
      onGrade={(ok, ms) => void grade(ok, ms)}
      onNext={next}
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={onExit}>✕</Button>
          <div className="flex-1">
            <p className="text-sm font-semibold">{title}<span className="float-right tabular-nums text-muted">{i + 1} / {queue.length}</span></p>
            <Bar label="Fortschritt" value={i / queue.length} />
          </div>
        </>
      }
    />
  )
}

/** Eine Stellung. Jede bekommt ihre eigene Karte (`key`): So kann nie die Auflösung der vorigen auf dem neuen Brett aufblitzen. */
function DrillCard({ it, again, others, top, onGrade, onNext }: { it: DrillItem; again: boolean; others: Others; top: ReactNode; onGrade: (ok: boolean, ms: number) => void; onNext: () => void }) {
  const [ready, setReady] = useState(false)
  const [fb, setFb] = useState<Feedback>(null)
  const failed = useRef(false)
  const t0 = useRef(performance.now())
  const abort = useRef<AbortController | null>(null)
  const player = useLinePlayer(it.color, fb?.kind)
  const prev = it.before.length ? playMoves(START_FEN, it.before).at(-1)! : null

  useEffect(() => {
    const t = setTimeout(() => {
      setReady(true)
      if (prev) play('move')
    }, prev ? 450 : 50)
    return () => {
      clearTimeout(t)
      abort.current?.abort()
    }
  }, [])

  const grade = (ok: boolean) => onGrade(ok, performance.now() - t0.current)

  const onMove = async (m: Move) => {
    if (m.san === it.san) {
      if (!failed.current) grade(true)
      play('good')
      setFb({ kind: 'right' })
      return
    }
    const known = others(it.key, it.color).find((o) => o.san === m.san)
    if (known) {
      setFb({ kind: 'other', move: m, text: `Das spielst du in „${known.name}“. Gefragt ist hier „${it.openingName}“.` })
      return
    }
    setFb({ kind: 'checking' })
    abort.current = new AbortController()
    let verdict: Verdict | undefined
    try {
      verdict = await judgeMove(it.fen, m, it.color, abort.current.signal)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    if (verdict?.good) setFb({ kind: 'other', move: m, text: 'Auch gut, aber nicht in deinem Repertoire.' })
    else {
      failed.current = true
      grade(false)
      play('bad')
      setFb({ kind: 'wrong', move: m, verdict })
    }
  }
  const reveal = () => {
    failed.current = true
    grade(false)
    setFb({ kind: 'wrong', move: null })
  }
  useKeys({ Enter: fb?.kind === 'right' ? onNext : undefined, Space: fb?.kind === 'right' ? onNext : undefined })

  const target = tryMove(it.fen, it.san)!
  const right = fb?.kind === 'right'
  const words = moveWords(target)
  return (
    <BoardLayout
      top={top}
      task={
        <Task title="Welchen Zug spielst du hier?" side={moveSide(it.color)}>
          <p>{it.openingName}{it.before.length === 0 ? ', erster Zug der Partie' : ''}{again && <b className="text-warn">. Noch einmal, weil es vorhin nicht geklappt hat.</b>}</p>
        </Task>
      }
      board={
        <Board
          fen={right ? target.after : ready || !prev ? it.fen : prev.before}
          orientation={it.color}
          movable={ready && !right && fb?.kind !== 'checking' ? it.color : null}
          lastMove={right ? [target.from, target.to] : ready && prev ? [prev.from, prev.to] : null}
          onMove={onMove}
          arrows={fb?.kind === 'wrong' ? [{ from: target.from, to: target.to }] : []}
          {...player.board}
        />
      }
    >
      {fb?.kind === 'checking' && <p className="text-muted">Zug wird geprüft …</p>}
      {fb?.kind === 'other' && <Note tone="info" title={moveWords(fb.move)}><p>{fb.text} Versuche es noch einmal.</p></Note>}
      {fb?.kind === 'wrong' && !player.active && (
        <CoachNote tone="bad" line={fb.move ? 'falsch' : 'gezeigt'} seed={it.fen} title={fb.move ? `Passt hier nicht: ${moveWords(fb.move)}` : `Hier kommt: ${words}`}>
          {fb.verdict?.text.map((t) => <p key={t}>{t}</p>)}
          <p>{fb.move && `Richtig ist: ${words}. `}{it.why}</p>
          <p>Spiele den grünen Pfeil jetzt auf dem Brett.</p>
        </CoachNote>
      )}
      {player.panel}
      {!player.active && fb?.kind !== 'checking' && (
        <div className="flex flex-wrap gap-2">
          {fb?.kind === 'wrong' && fb.move && (fb.verdict?.reply.length ?? 0) > 0 && <Button onClick={() => player.start({ title: 'Was nach deinem Zug passiert', fen: it.fen, moves: [fb.move!.san, ...fb.verdict!.reply] })}>▶ Warum nicht?</Button>}
          {ready && it.before.length > 0 && <Button onClick={() => player.start({ title: 'So kam es zu dieser Stellung', fen: START_FEN, moves: it.before, max: 99 })}>▶ Wie kam es dazu?</Button>}
        </div>
      )}
      {right && <CoachNote tone="good" line="richtig" seed={it.fen} title={`Richtig: ${words}`}><p>{it.why}</p></CoachNote>}
      {right ? <Button variant="primary" onClick={onNext}>Weiter</Button> : fb?.kind !== 'wrong' && <Button variant="ghost" onClick={reveal}>Weiß ich nicht</Button>}
    </BoardLayout>
  )
}
