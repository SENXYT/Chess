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
import { Actions, BoardLayout, Button, Note, RunTop } from './ui'
import type { RunSummary } from './PuzzleRun'
import { useLinePlayer } from './LinePlayer'
import { useKeys } from './useKeys'

type Feedback = { kind: 'right'; move: Move } | { kind: 'wrong'; move: Move | null; verdict?: Verdict } | { kind: 'other'; move: Move; text: string } | { kind: 'checking' } | null

type Others = (key: string, color: string) => { san: string; name: string; openingId: string; line: string }[]

/** Fragt einzelne Stellungen ab. Fehler werden in derselben Einheit noch einmal gefragt. */
export function OpeningDrill({ items, others, title, punish, onItem, onDone, onExit }: { items: DrillItem[]; others: Others; /** Fehler des Gegners bestrafen: freies Üben ohne spätere Abfrage */ punish?: boolean; title: string; onItem?: () => void; onDone: (s: RunSummary) => void; onExit: () => void }) {
  const [queue, setQueue] = useState(() => items.map((it) => ({ it, again: false })))
  const [i, setI] = useState(0)
  const solved = useRef(0)
  const results = useRef(new Map<DrillItem, boolean>())
  const cur = queue[i]!
  const { it } = cur

  const next = () => {
    if (i + 1 < queue.length) setI(i + 1)
    else {
      if (punish) return onDone({ solved: solved.current, total: items.length })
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
    onItem?.()
    if (ok) solved.current++
    else setQueue((q) => [...q, { it, again: true }])
    if (punish) return void logTime(ms)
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
      jump={!i || [...queue[i - 1]!.it.before, queue[i - 1]!.it.san].join() !== it.before.slice(0, -1).join()}
      others={others}
      punish={punish}
      onGrade={(ok, ms) => void grade(ok, ms)}
      onNext={next}
      top={
        <RunTop title={title} i={i} total={queue.length} onExit={onExit} />
      }
    />
  )
}

/** Beim Bestrafen gilt ein anderer Zug nur als richtig, wenn er fast genauso viel bringt (Prozentpunkte Gewinnchance). */
const SAME = 1.5
/** So lange ist „Richtig“ zu sehen, dann geht es von allein weiter (Millisekunden). */
const RIGHT_FOR = 900

/** Eine Stellung. Jede bekommt ihre eigene Karte (`key`): So kann nie die Auflösung der vorigen auf dem neuen Brett aufblitzen. */
function DrillCard({ it, again, jump, others, punish, top, onGrade, onNext }: { it: DrillItem; again: boolean; /** schließt nicht an die vorige Stellung an, z. B. bei einer Wiederholung */ jump: boolean; others: Others; punish?: boolean; top: ReactNode; onGrade: (ok: boolean, ms: number) => void; onNext: () => void }) {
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
      // Springt das Brett in eine andere Stellung, braucht das Auge einen Moment, bevor der Gegner zieht
    }, prev ? (jump ? 1000 : 450) : 50)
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
      setFb({ kind: 'right', move: m })
      return
    }
    const known = others(it.key, it.color).find((o) => o.san === m.san)
    if (known) {
      setFb({ kind: 'other', move: m, text: known.openingId === it.openingId ? `Das spielst du in der Variante „${known.line}“. Gefragt ist hier „${it.lineName}“.` : `Das spielst du in „${known.name}“. Gefragt ist hier „${it.openingName}“.` })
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
    if (verdict?.good && punish && verdict.loss < SAME) {
      if (!failed.current) grade(true)
      play('good')
      setFb({ kind: 'right', move: m })
    } else if (verdict?.good) setFb({ kind: 'other', move: m, text: punish ? 'Auch gut, aber ein anderer Zug bringt hier mehr.' : 'Auch gut. In dieser Eröffnung spielst du hier aber einen anderen Zug.' })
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

  const target = tryMove(it.fen, it.san)!
  const right = fb?.kind === 'right'
  // Nach dem richtigen Zug ohne Knopf weiter
  useEffect(() => {
    if (!right || punish) return
    const t = setTimeout(onNext, RIGHT_FOR)
    return () => clearTimeout(t)
  }, [right])
  const words = moveWords(target)
  const played = fb?.kind === 'right' ? fb.move : target
  /** Beim Bestrafen wird erst gezeigt, was die Strafe bringt */
  const explain = right && punish
  useKeys({ Enter: explain ? onNext : undefined })
  return (
    <BoardLayout
      top={top}
      task={
        !explain && <Task title={punish ? 'Fehler vom Gegner. Wie bestrafst du ihn?' : 'Welchen Zug spielst du hier?'} side={moveSide(it.color)} flash={right ? { tone: 'good', text: `Richtig: ${words}` } : undefined}>
          <p>{it.openingName}{it.before.length === 0 ? ', erster Zug der Partie' : ''}{again && <b className="text-warn">. Noch einmal, weil es vorhin nicht geklappt hat.</b>}</p>
        </Task>
      }
      board={
        <Board
          fen={right ? played.after : ready || !prev ? it.fen : prev.before}
          orientation={it.color}
          movable={ready && !right && fb?.kind !== 'checking' ? it.color : null}
          lastMove={right ? [played.from, played.to] : ready && prev ? [prev.from, prev.to] : null}
          onMove={onMove}
          arrows={fb?.kind === 'wrong' ? [{ from: target.from, to: target.to }] : !fb && jump && ready && prev ? [{ from: prev.from, to: prev.to, color: 'red' }] : []}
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
      {explain && !player.active && (
        <CoachNote tone="good" title={`Richtig: ${moveWords(played)}`} line="richtig">
          {played.san !== it.san && <p>Genauso gut ist: {words}.</p>}
          <p>{it.why}</p>
        </CoachNote>
      )}
      {player.panel}
      {!player.active && fb?.kind !== 'checking' && (
        <div className={`flex flex-wrap gap-2 ${right && !punish ? 'invisible' : ''}`}>
          {punish && it.line && (right || fb?.kind === 'wrong') && <Button onClick={() => player.start({ title: 'So bestrafst du den Fehler', fen: it.fen, moves: it.line! })}>▶ So geht es weiter</Button>}
          {fb?.kind === 'wrong' && fb.move && (fb.verdict?.reply.length ?? 0) > 0 && <Button onClick={() => player.start({ title: 'Was nach deinem Zug passiert', fen: it.fen, moves: [fb.move!.san, ...fb.verdict!.reply] })}>▶ Warum nicht?</Button>}
          {ready && !explain && it.before.length > 0 && <Button onClick={() => player.start({ title: 'So kam es zu dieser Stellung', fen: START_FEN, moves: it.before, max: 99 })}>▶ Wie kam es dazu?</Button>}
        </div>
      )}
      {explain && <Actions><Button variant="primary" onClick={onNext}>Weiter</Button></Actions>}
      {fb?.kind !== 'wrong' && !explain && <Actions><Button className={right ? 'invisible' : ''} onClick={reveal}>Weiß ich nicht</Button></Actions>}
    </BoardLayout>
  )
}
