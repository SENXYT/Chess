import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BlunderCheck, suitsCheck } from '../components/BlunderCheck'
import { HangingDrill, hangingCount } from '../components/HangingDrill'
import { RunResult, type RunSummary } from '../components/PuzzleRun'
import { Bar, Button, Loading, Note } from '../components/ui'
import type { Puzzle } from '../lib/db'
import { findPuzzles, recentIds, recordAttempt, recordHanging, shuffle } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import { getSettings } from '../lib/settings'

interface Item { p: Puzzle; side: 'mine' | 'theirs' }

async function loadItems(kind: 'check' | 'hanging', count: number): Promise<Item[]> {
  const { rating } = await currentRating((await getSettings()).startRating)
  if (kind === 'check') {
    const l = await findPuzzles({ rating, count: count * 4, themes: ['hangingPiece', 'fork', 'mateIn1', 'defensiveMove', 'pin'], exclude: await recentIds() })
    const out: Item[] = []
    for (const p of l) {
      if (out.length === count) break
      if (suitsCheck(p)) out.push({ p, side: 'mine' })
    }
    return out
  }
  const pool = await findPuzzles({ rating, count: 80, exclude: await recentIds() })
  const items = pool.map((p, i): Item => ({ p, side: i % 2 ? 'mine' : 'theirs' }))
  const withN = items.map((it) => ({ it, n: hangingCount(it.p, it.side) }))
  const some = withN.filter((x) => x.n >= 1 && x.n <= 4).slice(0, count - Math.floor(count / 5))
  const none = withN.filter((x) => x.n === 0).slice(0, count - some.length)
  return shuffle([...some, ...none].map((x) => x.it))
}

/** Auch als Baustein im Tagesplan nutzbar. */
export function CheckRun({ kind, count, onDone, onExit, onItem, onSkip }: { kind: 'check' | 'hanging'; count: number; onDone: (s: RunSummary) => void; onExit: () => void; onItem?: () => void; onSkip?: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null)
  const [error, setError] = useState('')
  const [i, setI] = useState(0)
  const solved = useRef(0)
  const t0 = useRef(performance.now())
  useEffect(() => {
    loadItems(kind, count).then(setItems).catch((e: Error) => setError(e.message))
  }, [])
  useEffect(() => {
    t0.current = performance.now()
  }, [i, items])
  if (error) return <div className="space-y-3 p-4"><Note tone="warn" title="Aufgaben nicht verfügbar">{error}</Note><div className="flex gap-2">{onSkip && <Button variant="primary" onClick={onSkip}>Diesen Block auslassen</Button>}<Button onClick={onExit}>Zurück</Button></div></div>
  if (!items) return <Loading text="Stellungen werden ausgesucht …" />
  const next = () => (i + 1 < items.length ? setI(i + 1) : onDone({ solved: solved.current, total: items.length }))
  if (!items.length) return <div className="space-y-3 p-4"><Note tone="info" title="Gerade keine passenden Stellungen" /><Button variant="primary" onClick={next}>Weiter</Button></div>
  const it = items[i]!
  const top = (
    <>
      <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={onExit}>✕</Button>
      <div className="flex-1">
        <p className="text-sm font-semibold">{kind === 'check' ? 'Patzer-Check' : 'Hängende Figuren'}<span className="float-right tabular-nums text-muted">{i + 1} / {items.length}</span></p>
        <Bar label="Fortschritt" value={i / items.length} />
      </div>
    </>
  )
  return kind === 'check' ? (
    <BlunderCheck key={i} puzzle={it.p} top={top} onNext={next} onResult={(r) => { onItem?.(); if (r.correct) solved.current++; void recordAttempt(it.p, { ...r, hints: 0, mode: 'check' }) }} />
  ) : (
    <HangingDrill key={i} puzzle={it.p} side={it.side} top={top} onNext={next} onResult={(ok) => { onItem?.(); if (ok) solved.current++; void recordHanging(it.p, ok, performance.now() - t0.current) }} />
  )
}

export default function CheckTraining({ kind }: { kind: 'check' | 'hanging' }) {
  const nav = useNavigate()
  const [done, setDone] = useState<RunSummary | null>(null)
  const [round, setRound] = useState(0)
  if (done)
    return kind === 'check' ? (
      <RunResult s={done} onAgain={() => { setDone(null); setRound(round + 1) }} onExit={() => nav('/taktik')} />
    ) : (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-3xl font-bold">{done.solved} von {done.total} richtig</h1>
        <p className="text-muted">Mach diesen Blick zur Gewohnheit: Vor jedem Zug einmal alle Figuren prüfen, deine und die des Gegners.</p>
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1" onClick={() => { setDone(null); setRound(round + 1) }}>Noch eine Runde</Button>
          <Button className="flex-1" onClick={() => nav('/taktik')}>Fertig</Button>
        </div>
      </div>
    )
  return <CheckRun key={round} kind={kind} count={kind === 'check' ? 5 : 10} onDone={setDone} onExit={() => nav('/taktik')} />
}
