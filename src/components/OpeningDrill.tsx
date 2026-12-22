import { useEffect, useRef, useState } from 'react'
import { formatLine, START_FEN, toGerman, tryMove, playMoves, type Move } from '../lib/chess'
import { db } from '../lib/db'
import { logTime } from '../lib/days'
import { engine } from '../lib/engine'
import { negate, winPercent } from '../lib/eval'
import { play } from '../lib/sound'
import { answerCard, ensureCard } from '../lib/srs'
import type { DrillItem } from '../lib/repertoire'
import { Board } from './Board'
import { Bar, BoardLayout, Button, Note } from './ui'
import type { RunSummary } from './PuzzleRun'
import { useKeys } from './useKeys'

/** Ist der Zug fast so gut wie der beste? (höchstens 5 Prozentpunkte Gewinnchance schlechter) */
export async function isGoodMove(fen: string, m: Move, signal?: AbortSignal): Promise<boolean> {
  if (m.san.endsWith('#')) return true
  const best = await engine.analyse({ fen, nodes: 150_000, signal })
  const after = await engine.analyse({ fen: m.after, nodes: 150_000, signal })
  if (!best.lines[0] || !after.lines[0]) return false
  return winPercent(best.lines[0]) - winPercent(negate(after.lines[0])) < 5
}

type Feedback = { kind: 'right' } | { kind: 'wrong'; san: string } | { kind: 'other'; san: string; text: string } | { kind: 'checking' } | null

/** Fragt einzelne Stellungen ab. Fehler werden in derselben Einheit noch einmal gefragt. */
export function OpeningDrill({ items, others, title, onDone, onExit }: { items: DrillItem[]; others: (key: string, color: string) => { san: string; name: string }[]; title: string; onDone: (s: RunSummary) => void; onExit: () => void }) {
  const [queue, setQueue] = useState(() => items.map((it) => ({ it, again: false })))
  const [i, setI] = useState(0)
  const [ready, setReady] = useState(false)
  const [fb, setFb] = useState<Feedback>(null)
  const failed = useRef(false)
  const solved = useRef(0)
  const t0 = useRef(performance.now())
  const abort = useRef<AbortController | null>(null)
  const cur = queue[i]!
  const { it } = cur
  const prev = it.before.length ? playMoves(START_FEN, it.before).at(-1)! : null

  useEffect(() => {
    setReady(false)
    setFb(null)
    failed.current = false
    t0.current = performance.now()
    const t = setTimeout(() => {
      setReady(true)
      if (prev) play('move')
    }, prev ? 450 : 50)
    return () => {
      clearTimeout(t)
      abort.current?.abort()
    }
  }, [i])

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
  const results = useRef(new Map<DrillItem, boolean>())

  const grade = async (ok: boolean) => {
    if (cur.again || results.current.has(it)) return
    results.current.set(it, ok)
    if (ok) solved.current++
    else setQueue((q) => [...q, { it, again: true }])
    const payload = { opening: { color: it.color, openingId: it.openingId, key: it.key, san: it.san } }
    if (!(await answerCard(it.id, ok ? 'good' : 'again'))) await ensureCard(it.id, 'opening', payload, ok ? 'good' : 'again')
    await logTime(performance.now() - t0.current)
  }

  const onMove = async (m: Move) => {
    if (m.san === it.san) {
      if (!failed.current) void grade(true)
      play('good')
      setFb({ kind: 'right' })
      return
    }
    const known = others(it.key, it.color).find((o) => o.san === m.san)
    if (known) {
      setFb({ kind: 'other', san: m.san, text: `Das spielst du in „${known.name}“. Gefragt ist hier „${it.openingName}“.` })
      return
    }
    setFb({ kind: 'checking' })
    abort.current = new AbortController()
    let good = false
    try {
      good = await isGoodMove(it.fen, m, abort.current.signal)
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
    if (good) setFb({ kind: 'other', san: m.san, text: 'Auch gut, aber nicht in deinem Repertoire.' })
    else {
      failed.current = true
      void grade(false)
      play('bad')
      setFb({ kind: 'wrong', san: m.san })
    }
  }
  const reveal = () => {
    failed.current = true
    void grade(false)
    setFb({ kind: 'wrong', san: '' })
  }
  useKeys({ Enter: fb?.kind === 'right' ? next : undefined, Space: fb?.kind === 'right' ? next : undefined })

  const target = tryMove(it.fen, it.san)!
  const right = fb?.kind === 'right'
  return (
    <BoardLayout
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={onExit}>✕</Button>
          <div className="flex-1">
            <p className="text-sm font-semibold">{title}<span className="float-right tabular-nums text-muted">{i + 1} / {queue.length}</span></p>
            <Bar label="Fortschritt" value={i / queue.length} />
          </div>
        </>
      }
      board={
        <Board
          fen={right ? target.after : ready || !prev ? it.fen : prev.before}
          orientation={it.color}
          movable={ready && !right && fb?.kind !== 'checking' ? it.color : null}
          lastMove={right ? [target.from, target.to] : ready && prev ? [prev.from, prev.to] : null}
          onMove={(m) => void onMove(m)}
          arrows={fb?.kind === 'wrong' ? [{ from: target.from, to: target.to }] : []}
        />
      }
    >
      <div>
        <p className="text-lg font-bold">{it.openingName}: Welchen Zug spielst du?</p>
        <p className="text-muted">{it.before.length ? formatLine(START_FEN, it.before) : 'Erster Zug der Partie'}</p>
        {cur.again && <p className="font-semibold text-warn">! Noch einmal, weil es vorhin nicht geklappt hat.</p>}
      </div>
      {fb?.kind === 'checking' && <p className="text-muted">Zug wird geprüft …</p>}
      {fb?.kind === 'other' && <Note tone="info" title={toGerman(fb.san)}><p>{fb.text} Versuche es noch einmal.</p></Note>}
      {fb?.kind === 'wrong' && <Note tone="bad" title={fb.san ? `${toGerman(fb.san)} passt hier nicht` : `Hier kommt ${toGerman(it.san)}`}><p>{fb.san && `Richtig ist ${toGerman(it.san)}. `}{it.why}</p><p>Spiele den Zug jetzt auf dem Brett.</p></Note>}
      {right && <Note tone="good" title={`${toGerman(it.san)} ist richtig`}><p>{it.why}</p></Note>}
      {right ? <Button variant="primary" onClick={next}>Weiter</Button> : fb?.kind !== 'wrong' && <Button variant="ghost" onClick={reveal}>Weiß ich nicht</Button>}
    </BoardLayout>
  )
}
