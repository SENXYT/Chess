import { useEffect, useRef, useState, type ReactNode } from 'react'
import { tryMove, turnOf, uciOf, type Move } from '../lib/chess'
import { logTime } from '../lib/days'
import { db, type SrsCard } from '../lib/db'
import { explainGood } from '../lib/explain'
import { judgeMove, verdictText, type Verdict } from '../lib/judge'
import { play } from '../lib/sound'
import { answerCard } from '../lib/srs'
import { moveWords } from '../lib/words'
import { Board, type Arrow } from './Board'
import { useLinePlayer } from './LinePlayer'
import { useRefutation } from './useRefutation'
import type { RunSummary } from './PuzzleRun'
import { CoachNote } from './Coach'
import { Bar, BoardLayout, Button, Note } from './ui'
import { useKeys } from './useKeys'

type Fb = { kind: 'checking' } | { kind: 'wrong'; move: Move; same: boolean } | { kind: 'right'; move: Move } | { kind: 'shown' } | null

/** Eigene Fehler: erst selbst suchen, dann auflösen. */
export function MistakeRun({ cards, title, talk, onDone, onExit }: {
  cards: Pick<SrsCard, 'id' | 'mistake'>[]
  title: string
  /** Der Coach geht gerade die Partie durch: eine Stellung, ohne Abfrage-Kartei, mit eigener Frage und Fortschritt. */
  talk?: { ask: ReactNode; progress: ReactNode }
  onDone: (s: RunSummary) => void
  onExit: () => void
}) {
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
    ref.clear()
    setHint(false)
    graded.current = false
    t0.current = performance.now()
    return () => ac.current?.abort()
  }, [i])
  const cur = queue[i]!
  const d = cur.c.mistake!
  const me = turnOf(d.fen)
  const best = tryMove(d.fen, d.best)!
  const old = tryMove(d.fen, d.played)!
  const ref = useRefutation(me)
  const player = useLinePlayer(me, `${i}:${fb?.kind ?? ''}`)

  const grade = (ok: boolean) => {
    if (graded.current) return
    graded.current = true
    if (cur.again) return
    if (talk) { if (ok) solved.current++; return void logTime(performance.now() - t0.current) }
    if (ok) solved.current++
    else setQueue((q) => [...q, { c: cur.c, again: true }])
    void answerCard(cur.c.id, ok ? (hint ? 'hard' : 'good') : 'again')
    void logTime(performance.now() - t0.current)
    void db.attempts.add({ at: Date.now(), puzzleId: cur.c.id, rating: 0, themes: d.motifs, correct: ok, hints: hint ? 1 : 0, ms: performance.now() - t0.current, mode: 'review' })
  }
  const onMove = async (m: Move) => {
    let ok = d.accepted.includes(uciOf(m)) || m.san.endsWith('#')
    let verdict: Verdict | undefined
    if (!ok && m.san !== d.played) {
      setFb({ kind: 'checking' })
      ac.current = new AbortController()
      try {
        verdict = await judgeMove(d.fen, m, me, ac.current.signal)
        ok = verdict.good
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    play(ok ? 'good' : 'bad')
    grade(ok)
    if (ok) setFb({ kind: 'right', move: m })
    else {
      setFb({ kind: 'wrong', move: m, same: m.san === d.played })
      void ref.show(d.fen, m, verdict)
    }
  }
  const retry = () => {
    ref.clear()
    setFb(null)
  }
  const next = () => (i + 1 < queue.length ? setI(i + 1) : onDone({ solved: solved.current, total: cards.length }))
  /** Übung wegwerfen, auch ihre Wiederholung in dieser Runde */
  const drop = () => {
    const id = cur.c.id
    void db.cards.delete(id)
    const rest = queue.filter((x, j) => j <= i || x.c.id !== id)
    setQueue(rest)
    if (i + 1 < rest.length) setI(i + 1)
    else onDone({ solved: solved.current, total: cards.length })
  }
  const over = fb?.kind === 'right' || fb?.kind === 'shown'
  const wrong = fb?.kind === 'wrong'
  useKeys({ Enter: over ? next : wrong ? retry : undefined, Space: over ? next : undefined })
  const shown = fb?.kind === 'right' ? fb.move : fb?.kind === 'shown' ? best : null
  // Am Anfang zeigt ein roter Pfeil den Zug aus der Partie, am Ende ein grüner den besten.
  const arrows: Arrow[] = over ? [{ from: best.from, to: best.to }] : [{ from: old.from, to: old.to, color: 'red' }]
  const same = fb?.kind === 'right' && uciOf(fb.move) === d.best
  const good = explainGood(d.fen, d.bestLine)
  return (
    <BoardLayout
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={onExit}>✕</Button>
          {talk ? talk.progress : <div className="flex-1">
            <p className="text-sm font-semibold">{title}<span className="float-right tabular-nums text-muted">{i + 1} / {queue.length}</span></p>
            <Bar label="Fortschritt" value={i / queue.length} />
          </div>}
        </>
      }
      board={
        <Board
          fen={shown ? shown.after : d.fen}
          orientation={me}
          movable={fb === null ? me : null}
          lastMove={shown ? [shown.from, shown.to] : null}
          onMove={onMove}
          arrows={arrows}
          marks={hint && !over ? { [best.from]: 'hint' } : undefined}
          {...(wrong ? ref.board : null)}
          {...(player.board ? { ...player.board, marks: undefined } : null)}
        />
      }
    >
      {!over && !wrong && talk?.ask}
      {!over && !wrong && !talk && (
        <div>
          <p className="text-lg font-bold">Finde hier einen besseren Zug</p>
          <p className="text-muted">Der rote Pfeil zeigt deinen Zug aus der Partie: {moveWords(old)}. ({d.label})</p>
        </div>
      )}
      {fb?.kind === 'checking' && <p className="text-muted">Zug wird geprüft …</p>}
      {fb?.kind === 'wrong' && (
        <CoachNote tone="bad" title={fb.same ? 'Das war dein Zug aus der Partie' : `Das hilft nicht: ${moveWords(fb.move)}`} line="falsch" seed={cur.c.id + fb.move.san} talk={!!talk}>
          {ref.state && !ref.state.verdict && <p>Mal sehen, was der Gegner darauf macht …</p>}
          {ref.state?.reply && <p><b>Der Gegner antwortet:</b> {moveWords(ref.state.reply)}</p>}
          {ref.state?.verdict && verdictText(ref.state.verdict).map((t) => <p key={t}>{t}</p>)}
        </CoachNote>
      )}
      {over && !player.active && (
        <>
          <CoachNote tone="good" mood={fb.kind === 'right' ? 'froh' : 'normal'} title={fb.kind === 'right' ? `Gut: ${moveWords(fb.move)}` : `Am besten war: ${moveWords(best)}`} line={fb.kind === 'right' ? (hint ? 'hilfe' : 'richtig') : 'gezeigt'} seed={cur.c.id} talk={!!talk} also={talk && ['Das war das Problem an deinem Zug.', ...(d.explanation.length ? d.explanation : ['Deine Gewinnchance ist dadurch gesunken.'])]}>
            {fb.kind === 'right' && !same && <p>Noch etwas besser (grüner Pfeil): {moveWords(best)}</p>}
            {good.length > 0 ? good.map((t) => <p key={t}>{t}</p>) : <p>Hier gibt es keinen einzelnen Grund, den ich sicher nennen kann. Sieh dir an, wie es weitergeht.</p>}
          </CoachNote>
          <Note tone="bad" title={`Dein Zug damals: ${moveWords(old)}`}>
            {d.explanation.length > 0 ? d.explanation.map((t) => <p key={t}>{t}</p>) : <p>{d.drop ? `Deine Gewinnchance fiel von ${d.drop[0]} % auf ${d.drop[1]} %.` : 'Danach stehst du schlechter.'} Sieh dir an, wie es weitergeht.</p>}
          </Note>
        </>
      )}
      {player.panel}
      {!player.active && over && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Button onClick={() => player.start({ title: 'Mit dem besseren Zug', fen: d.fen, moves: d.bestLine })}>▶ Besseren Zug zeigen</Button>
          {(d.replyLine?.length ?? 0) > 0 && <Button onClick={() => player.start({ title: 'Mit deinem Zug von damals', fen: d.fen, moves: [d.played, ...d.replyLine!] })}>▶ Deinen Zug zeigen</Button>}
        </div>
      )}
      {!player.active && wrong && (ref.state?.verdict?.reply.length ?? 0) > 1 && (
        <Button onClick={() => player.start({ title: 'So geht es nach deinem Zug weiter', fen: fb.move.after, moves: ref.state!.verdict!.reply })}>▶ Zeigen, wie es weitergeht</Button>
      )}
      <div className="flex flex-wrap gap-2">
        {over ? <Button variant="primary" className="flex-1" onClick={next}>Weiter</Button> : (
          <>
            {wrong && <Button variant="primary" className="flex-1" onClick={retry}>Noch einmal versuchen</Button>}
            {!hint && !wrong && <Button onClick={() => setHint(true)}>Hinweis: Figur</Button>}
            <Button variant="ghost" onClick={() => { grade(false); ref.clear(); setFb({ kind: 'shown' }) }}>Lösung zeigen</Button>
          </>
        )}
      </div>
      {fb?.kind !== 'checking' && !talk && <Button variant="ghost" className="self-start !text-sm" onClick={drop}>Diese Stellung nicht mehr üben</Button>}
    </BoardLayout>
  )
}
