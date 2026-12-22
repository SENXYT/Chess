import { useEffect, useRef, useState } from 'react'
import { formatLine, toGerman, tryMove, turnOf, uciOf, type Move } from '../lib/chess'
import { logTime } from '../lib/days'
import { db, type SrsCard } from '../lib/db'
import { play } from '../lib/sound'
import { answerCard } from '../lib/srs'
import { Board, type Arrow } from './Board'
import { isGoodMove } from './OpeningDrill'
import type { RunSummary } from './PuzzleRun'
import { Bar, BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'

type Fb = { kind: 'checking' } | { kind: 'wrong'; san: string; same: boolean } | { kind: 'right'; move: Move } | { kind: 'shown' } | null

/** Eigene Fehler: erst selbst suchen, dann auflösen. */
export function MistakeRun({ cards, title, onDone, onExit }: { cards: SrsCard[]; title: string; onDone: (s: RunSummary) => void; onExit: () => void }) {
  const [queue, setQueue] = useState(() => cards.map((c) => ({ c, again: false })))
  const [i, setI] = useState(0)
  const [fb, setFb] = useState<Fb>(null)
  const [hint, setHint] = useState(false)
  const graded = useRef(false)
  const solved = useRef(0)
  const t0 = useRef(performance.now())
  const ac = useRef<AbortController | null>(null)
  useEffect(() => {
    setFb(null)
    setHint(false)
    graded.current = false
    t0.current = performance.now()
    return () => ac.current?.abort()
  }, [i])
  const cur = queue[i]!
  const d = cur.c.mistake!
  const me = turnOf(d.fen)
  const best = tryMove(d.fen, d.best)!

  const grade = (ok: boolean) => {
    if (graded.current) return
    graded.current = true
    if (cur.again) return
    if (ok) solved.current++
    else setQueue((q) => [...q, { c: cur.c, again: true }])
    void answerCard(cur.c.id, ok ? (hint ? 'hard' : 'good') : 'again')
    void logTime(performance.now() - t0.current)
    void db.attempts.add({ at: Date.now(), puzzleId: cur.c.id, rating: 0, themes: d.motifs, correct: ok, hints: hint ? 1 : 0, ms: performance.now() - t0.current, mode: 'review' })
  }
  const onMove = async (m: Move) => {
    let ok = d.accepted.includes(uciOf(m)) || m.san.endsWith('#')
    if (!ok && m.san !== d.played) {
      setFb({ kind: 'checking' })
      ac.current = new AbortController()
      try {
        ok = await isGoodMove(d.fen, m, ac.current.signal)
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    play(ok ? 'good' : 'bad')
    if (ok) {
      grade(true)
      setFb({ kind: 'right', move: m })
    } else {
      grade(false)
      setFb({ kind: 'wrong', san: m.san, same: m.san === d.played })
    }
  }
  const next = () => (i + 1 < queue.length ? setI(i + 1) : onDone({ solved: solved.current, total: cards.length }))
  const over = fb?.kind === 'right' || fb?.kind === 'shown'
  useKeys({ Enter: over ? next : undefined, Space: over ? next : undefined })
  const shown = fb?.kind === 'right' ? fb.move : fb?.kind === 'shown' ? best : null
  const arrows: Arrow[] = fb?.kind === 'shown' ? [{ from: best.from, to: best.to }] : []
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
      board={<Board fen={shown ? shown.after : d.fen} orientation={me} movable={over || fb?.kind === 'checking' ? null : me} lastMove={shown ? [shown.from, shown.to] : null} onMove={(m) => void onMove(m)} arrows={arrows} marks={hint && !over ? { [best.from]: 'hint' } : undefined} />}
    >
      <div>
        <p className="text-lg font-bold">Was ist hier besser als {toGerman(d.played)}?</p>
        <p className="text-muted">Deine Partie: {d.label}. Such den besseren Zug selbst.</p>
      </div>
      {fb?.kind === 'checking' && <p className="text-muted">Zug wird geprüft …</p>}
      {fb?.kind === 'wrong' && <Note tone="bad" title={fb.same ? 'Das war dein Zug aus der Partie' : `${toGerman(fb.san)} löst das Problem nicht`}><p>Versuche es noch einmal. Welche Schachs, Schlagzüge und Drohungen gibt es?</p></Note>}
      {over && (
        <Note tone={fb.kind === 'right' ? 'good' : 'info'} title={fb.kind === 'right' ? `${toGerman(fb.move.san)} ist gut` : `Am besten war ${toGerman(best.san)}`}>
          {d.explanation.length > 0 && <p className="font-semibold">Zu {toGerman(d.played)} in der Partie:</p>}
          {d.explanation.map((t) => <p key={t}>{t}</p>)}
          <p>Beste Variante: {formatLine(d.fen, d.bestLine, 6)}</p>
        </Note>
      )}
      <div className="flex flex-wrap gap-2">
        {over ? <Button variant="primary" className="flex-1" onClick={next}>Weiter</Button> : (
          <>
            {!hint && <Button onClick={() => setHint(true)}>Hinweis: Figur</Button>}
            <Button variant="ghost" onClick={() => { grade(false); setFb({ kind: 'shown' }) }}>Lösung zeigen</Button>
          </>
        )}
      </div>
    </BoardLayout>
  )
}
