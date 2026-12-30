import { useEffect, useMemo, useState } from 'react'
import { playMoves, type Color, type Move } from '../lib/chess'
import { explainGood } from '../lib/explain'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'
import type { Arrow } from './Board'
import { Button, CloseButton } from './ui'

export interface PlayLine {
  title: string
  fen: string
  /** Züge in UCI oder SAN */
  moves: string[]
  /** so viele Halbzüge höchstens zeigen */
  max?: number
}

const NEXT = 3
/** Nummerierte Pfeile für die kommenden Züge: grün = ich, rot = Gegner */
export function futureArrows(moves: Move[], me: Color, n = NEXT): Arrow[] {
  return moves.slice(0, n).map((m, i) => ({ from: m.from, to: m.to, color: m.color === me ? 'green' : 'red', ...(moves.length > 1 && n > 1 ? { label: String(i + 1) } : {}) }))
}

/** Spielt eine Zugfolge auf dem großen Brett vor – so sieht man, was als Nächstes passiert. */
export function useLinePlayer(me: Color, resetKey: unknown) {
  const [line, setLine] = useState<PlayLine | null>(null)
  const [i, setI] = useState(0)
  const [auto, setAuto] = useState(false)
  // Gleich beim Zeichnen zurücksetzen, nicht danach: Sonst steht die alte Vorführung noch einen Augenblick auf dem Brett.
  const [key, setKey] = useState(resetKey)
  if (key !== resetKey) {
    setKey(resetKey)
    setLine(null)
    setAuto(false)
  }
  const moves = useMemo(() => (line ? playMoves(line.fen, line.moves.slice(0, line.max ?? 7)) : []), [line])
  const go = (n: number) => {
    const m = moves[n - 1]
    if (m && n > i) play(m.captured ? 'capture' : 'move')
    setI(n)
  }
  useEffect(() => {
    if (!auto || !line) return
    if (i >= moves.length) return setAuto(false)
    const t = setTimeout(() => go(i + 1), i === 0 ? 900 : 1500)
    return () => clearTimeout(t)
  }, [auto, i, line])

  const start = (l: PlayLine) => {
    window.scrollTo(0, 0) // das Brett muss ganz zu sehen sein
    setLine(l)
    setI(0)
    setAuto(true)
  }
  const cur = i > 0 ? moves[i - 1] : undefined
  const note = useMemo(() => (cur ? explainGood(cur.before, moves.slice(i - 1).map((m) => m.san), null, me)[0] : undefined), [cur])
  if (!line || !moves.length) return { active: false as const, start, stop: () => setLine(null), board: null, panel: null }

  const step = (n: number) => {
    setAuto(false)
    go(Math.max(0, Math.min(moves.length, n)))
  }
  return {
    active: true as const,
    start,
    stop: () => setLine(null),
    board: {
      fen: cur?.after ?? line.fen,
      lastMove: cur ? ([cur.from, cur.to] as [string, string]) : null,
      arrows: futureArrows(moves.slice(i), me),
    },
    panel: (
      <section aria-label={line.title} className="rounded-2xl bg-sunken p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="font-bold">{line.title}</p>
          <CloseButton label="Vorführung schließen" onClick={() => setLine(null)} />
        </div>
        <div className="min-h-20" aria-live="polite">
          {cur ? (
            <>
              <p><b>{cur.color === me ? 'Du' : 'Gegner'}:</b> {moveWords(cur)}</p>
              {note && <p className="text-sm text-muted">{note}</p>}
            </>
          ) : (
            <p className="text-muted">Grüne Pfeile sind deine Züge, rote die vom Gegner. Die Zahlen zeigen die Reihenfolge.</p>
          )}
        </div>
        <div className="mt-2 grid grid-cols-[1fr_1fr_1fr_auto] items-center gap-2">
          <Button className="bg-surface!" aria-label="Vorführung: Zug zurück" disabled={i === 0} onClick={() => step(i - 1)}>◀</Button>
          <Button variant="primary" aria-label={auto ? 'Anhalten' : i >= moves.length ? 'Noch einmal zeigen' : 'Abspielen'} onClick={() => { if (i >= moves.length) setI(0); setAuto(!auto) }}>{auto ? '❚❚' : i >= moves.length ? '↻' : '▶▶'}</Button>
          <Button className="bg-surface!" aria-label="Vorführung: Zug vor" disabled={i >= moves.length} onClick={() => step(i + 1)}>▶</Button>
          <span className="min-w-12 text-right text-sm tabular-nums text-muted">{i} / {moves.length}</span>
        </div>
      </section>
    ),
  }
}

