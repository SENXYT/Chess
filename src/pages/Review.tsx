import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Board, type Arrow } from '../components/Board'
import { CoachNote, CoachSays, useCoach } from '../components/Coach'
import { BoardWithEval } from '../components/EvalBar'
import { useLinePlayer } from '../components/LinePlayer'
import { MoveStrip } from '../components/Moves'
import { useKeys } from '../components/useKeys'
import { useRefutation } from '../components/useRefutation'
import { practiceLink, useTheoryOf } from '../components/Theorie'
import { Actions, CloseButton, BoardLayout, Button, LinkButton, Loading, Panel, type Tone } from '../components/ui'
import { gameAccuracy, gameMoves, mistakesOf, queueGames } from '../lib/analysis'
import { START_FEN, tryMove, uciOf, type Move } from '../lib/chess'
import { gameComment, barValue, improvedAccuracy, withoutSolution } from '../lib/comment'
import { logTime } from '../lib/days'
import { db } from '../lib/db'
import { CLASS_INFO } from '../lib/eval'
import { judgeMove, verdictText, type Verdict } from '../lib/judge'
import { lessonOf, reviewStops } from '../lib/review'
import { saveSettings, useSettings } from '../lib/settings'
import { hush, prepareVoice } from '../lib/stimme'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'

/** Wenig Text: nur der wichtigste Grund, er steht immer zuerst. */
const main = (reasons: string[]) => reasons.slice(0, 1).map((t) => <p key={t}>{t}</p>)

const SkipIcon = () => <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden className="shrink-0"><path d="M4 5l8 7-8 7zM12 5l8 7-8 7z" /></svg>

/** Der eigene Fehler wird noch einmal gespielt. */
type Retry = { hint: boolean; fb: null | { kind: 'prüfen' } | { kind: 'falsch'; move: Move; same: boolean } | { kind: 'richtig'; move: Move } }

/**
 * Der Coach geht die eigene Partie durch: „Weiter“ geht Zug für Zug, zu jedem sagt er etwas. Zu den wichtigen Momenten kann man springen.
 * Bei Fehlern erklärt er erst nur, was schiefging. Den besseren Zug findet man selbst („Noch einmal“) oder lässt ihn sich zeigen.
 */
export default function Review() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  /** Von der Übersicht direkt zu einem Zug: `?zug=` = Zahl der Halbzüge auf dem Brett */
  const wanted = useSearchParams()[0].get('zug')
  const coach = useCoach()
  const s = useSettings()
  const g = useLiveQuery(async () => (await db.games.get(id)) ?? null, [id])
  /** so viele Halbzüge stehen auf dem Brett; null = noch nicht losgegangen */
  const [ply, setPly] = useState<number | null>(null)
  /** Ziel, zu dem das Brett gerade läuft */
  const [target, setTarget] = useState<number | null>(null)
  const [ended, setEnded] = useState(false)
  const [showBest, setShowBest] = useState(false)
  const [retry, setRetry] = useState<Retry | null>(null)
  const [improved, setImproved] = useState<ReadonlySet<number>>(new Set())
  const t0 = useRef(performance.now())
  const report = g?.state === 'done' ? g.report : undefined
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const theory = useTheoryOf(g, moves)
  const stops = useMemo(() => (g && report ? reviewStops({ ...g, report }, moves, theory?.slip?.ply ?? report.leftBookAt) : []), [g?.id, report, moves, theory])
  const cards = useMemo(() => new Map(g && report ? mistakesOf({ ...g, report }, moves).map((x) => [x.data.ply, x.data]) : []), [g?.id, report, moves])
  const at = ply ?? 0
  const walking = target !== null && at !== target
  const player = useLinePlayer(g?.myColor ?? 'w', `${at}:${showBest}:${retry?.fb?.kind ?? retry}`)
  const ref = useRefutation(g?.myColor ?? 'w')

  useEffect(() => { if (coach && s?.voice !== 'tippen') void prepareVoice(coach) }, [coach, s?.voice])
  useEffect(() => { if (g && g.state === 'pending') void queueGames([g.id]) }, [g?.id])
  // Das Brett läuft zum nächsten wichtigen Moment, höchstens etwa zwei Sekunden lang
  useEffect(() => {
    if (target === null || at === target) return
    const t = setTimeout(() => {
      if (at + 1 === target) play(moves[at]!.captured ? 'capture' : 'move')
      setPly(at + 1)
    }, Math.min(350, 2000 / Math.max(1, target - at + 2)))
    return () => clearTimeout(t)
  }, [at, target])
  useEffect(() => { if (ended) void db.games.update(id, { reviewedAt: Date.now() }) }, [ended, id])

  const clean = () => { hush(); ref.clear(); setShowBest(false); setRetry(null); setEnded(false); player.stop() }
  /** Einzelner Zug über Leiste oder Pfeile */
  const go = (n: number) => { clean(); setTarget(null); setPly(Math.max(0, Math.min(moves.length, n))) }
  const upcoming = stops.find((x) => x.ply + 1 > (target ?? at))
  const track = () => {
    void logTime(Math.min(120_000, performance.now() - t0.current))
    t0.current = performance.now()
  }
  /** Genau ein Zug weiter, nach dem letzten der Abschluss. Läuft das Brett gerade, geht es gleich ans Ziel. */
  const next = () => {
    track()
    if (walking) return go(target)
    if (at >= moves.length) { clean(); return setEnded(true) }
    play(moves[at]!.captured ? 'capture' : 'move')
    go(at + 1)
  }
  /** Zum nächsten wichtigen Moment vorspulen */
  const skip = () => { track(); clean(); setTarget(upcoming!.ply + 1) }
  // Es geht mit dem ersten Zug los, oder mit dem, der in der Übersicht angetippt wurde
  useEffect(() => { if (report && ply === null) { if (wanted === null) next(); else go(Math.trunc(Number(wanted)) || 0) } }, [report, ply])
  const exit = () => nav(`/partien/${encodeURIComponent(id)}`)
  const free = !!report && !ended && !player.active
  const solved = retry?.fb?.kind === 'richtig'
  useKeys({
    Enter: free && (!retry || solved) ? next : undefined,
    ArrowLeft: free && !retry && !walking && at > 0 ? () => go(at - 1) : undefined,
    ArrowRight: free && !retry && at < moves.length ? next : undefined,
  })
  if (g === undefined || !s) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const me = g.myColor
  const top = (
    <>
      <CloseButton onClick={exit} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{g.white} – {g.black}</p>
        <div role="progressbar" aria-label="Fortschritt" aria-valuenow={at} aria-valuemin={0} aria-valuemax={moves.length} className="relative mt-1.5 h-1 rounded-full bg-line">
          <span className="block h-full rounded-full bg-accent" style={{ width: `${(at / Math.max(1, moves.length)) * 100}%` }} />
          {/* Punkte: die wichtigen Momente */}
          {stops.map((x) => <span key={x.ply} aria-hidden className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-bg ${x.ply < at ? 'bg-accent' : 'bg-muted'}`} style={{ left: `${((x.ply + 1) / Math.max(1, moves.length)) * 100}%` }} />)}
        </div>
      </div>
      {coach && (
        <button type="button" role="switch" aria-checked={s.voice !== 'tippen'} aria-label="Coach spricht" onClick={() => { hush(); void saveSettings({ voice: s.voice === 'tippen' ? 'immer' : 'tippen' }) }} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-sunken">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={s.voice === 'tippen' ? 'M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5' : 'M4 9v6h4l5 4V5L8 9zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8.500 8.500 0 0 1 0 11'} /></svg>
        </button>
      )}
    </>
  )
  const cur = at > 0 ? moves[at - 1]! : null
  const fen = cur?.after ?? g.startFen ?? START_FEN
  if (!report) {
    return (
      <BoardLayout top={top} board={<BoardWithEval value={null} orientation={me}><Board fen={fen} orientation={me} /></BoardWithEval>}>
        <CoachSays line={null} seed={id}><p className="font-bold">Deine Partie wird noch durchgerechnet. Gleich geht es los.</p></CoachSays>
        <AnalysisStatus />
      </BoardLayout>
    )
  }

  const c = cur && !walking && !ended ? gameComment({ ...g, report }, moves, at - 1) : null
  const card = c?.mine ? cards.get(at - 1) : undefined
  const stop = stops.find((x) => x.ply === at - 1)
  const slip = c && theory?.slip?.ply === at - 1 ? theory.slip : null
  const before = barValue(g.evals[retry || showBest ? at - 1 : at]!)
  // Nach einem falschen Versuch steht eine neue Stellung auf dem Brett: Der Balken zeigt, wie viel der Zug kostet.
  const cost = retry?.fb?.kind === 'falsch' ? ref.state?.verdict?.loss : undefined
  const bar = cost === undefined ? before : { white: Math.max(0, Math.min(100, before.white + (me === 'w' ? -cost : cost))), short: '', words: cost < 5 ? 'Der Zug ändert kaum etwas' : 'Nach diesem Zug stehst du schlechter' }

  const onRetry = async (m: Move) => {
    // Der Zug, den die App selbst als besten nennt, gilt immer: Nachgerechnet wird kürzer, das kann abweichen.
    let ok = !!card?.accepted.includes(uciOf(m)) || m.san.endsWith('#') || m.san === c?.better?.move.san
    let verdict: Verdict | undefined
    const same = m.san === cur!.san
    if (!ok && !same) {
      setRetry((r) => r && { ...r, fb: { kind: 'prüfen' } })
      try {
        verdict = await judgeMove(cur!.before, m, me)
        ok = verdict.good
      } catch { return setRetry((r) => r && { ...r, fb: null }) }
    }
    play(ok ? 'good' : 'bad')
    if (ok) {
      setImproved((x) => new Set([...x, at - 1]))
      setRetry((r) => r && { ...r, fb: { kind: 'richtig', move: m } })
    } else {
      setRetry((r) => r && { ...r, fb: { kind: 'falsch', move: m, same } })
      void ref.show(cur!.before, m, verdict)
    }
  }
  const again = () => { ref.clear(); setRetry((r) => r && { ...r, fb: null }) }

  const small = 'flex-1 whitespace-nowrap px-1! text-[0.9375rem]!'
  const buttons = (extra: ReactNode, primary = <Button variant="primary" className="flex-1" onClick={next}>Weiter</Button>) => (
    <Actions steady>{extra}{primary}</Actions>
  )
  let board: ReactNode
  let body: ReactNode

  if (ended) {
    const lesson = lessonOf(report)
    const wrongs = stops.filter((x) => x.kind === 'fehler'), errors = wrongs.length
    const fixed = wrongs.filter((x) => improved.has(x.ply)).length // `improved` enthält auch ungenaue Züge
    const acc = gameAccuracy({ ...g, report }).mine
    const better = Math.min(100, acc + improvedAccuracy(report, g.evals, moves, me, improved) - report.accuracy)
    const gain = Math.round(better) > Math.round(acc)
    board = <Board fen={fen} orientation={me} lastMove={cur ? [cur.from, cur.to] : null} />
    body = (
      <>
        <CoachSays line={report.moments.length ? 'abschied' : 'fehlerfrei'} seed={id} mood="froh" also={lesson ? [lesson.theme.tip] : undefined}>
          {fixed > 0 && <p>{fixed >= errors ? (errors === 1 ? 'Den besseren Zug hast du selbst gefunden.' : `Du hast alle ${errors} besseren Züge selbst gefunden.`) : `Du hast ${fixed} von ${errors} besseren Zügen selbst gefunden.`}</p>}
        </CoachSays>
        <dl className={`grid border-t border-line pt-5 ${gain ? 'grid-cols-2' : ''}`}>
          <div><dd className="text-4xl font-bold tabular-nums">{Math.round(acc)} %</dd><dt className="text-sm text-muted">deine Genauigkeit</dt></div>
          {gain && <div className="pl-2"><dd className="text-4xl font-bold tabular-nums text-good">{Math.round(better)} %</dd><dt className="text-sm text-muted">mit deinen besseren Zügen</dt></div>}
        </dl>
        {lesson && (
          <Panel title={`Das nimmst du mit: ${lesson.theme.name}`}>
            <p>{lesson.theme.tip}</p>
            {lesson.times > 1 && <p className="mt-1 text-muted">Darum ging es in dieser Partie {['zweimal', 'dreimal', 'viermal', 'fünfmal'][lesson.times - 2] ?? 'oft'}.</p>}
            <LinkButton variant="primary" className="mt-3 w-full" to={`/taktik/ueben?motiv=${lesson.theme.key}`}>Genau das üben</LinkButton>
          </Panel>
        )}
        <Button variant={lesson ? 'secondary' : 'primary'} onClick={exit}>Fertig</Button>
      </>
    )
  } else if (retry && cur && c) {
    const fb = retry.fb
    const wrong = fb?.kind === 'falsch'
    const best = c.better?.move
    const line = g.evals[at - 1]!
    const asGood = (m: Move) => line.alts.some((a) => a.move === uciOf(m) && a.cp === line.cp && a.mate === line.mate)
    board = (
      <Board
        fen={fb?.kind === 'richtig' ? fb.move.after : cur.before}
        orientation={me}
        movable={fb === null ? me : null}
        lastMove={fb?.kind === 'richtig' ? [fb.move.from, fb.move.to] : null}
        onMove={onRetry}
        arrows={fb ? [] : [{ from: cur.from, to: cur.to, color: 'red' }]}
        marks={retry.hint && !solved && best ? { [best.from]: 'hint' } : undefined}
        {...(wrong ? ref.board : null)}
        {...player.board}
      />
    )
    body = (
      <>
        {!fb && (
          <CoachSays line={null} seed={`${id}:${at}`}>
            <p className="text-lg font-semibold">Zug {cur.before.split(' ')[5]}: Finde einen besseren Zug.</p>
            <p className="text-muted">Roter Pfeil: dein Zug aus der Partie.</p>
          </CoachSays>
        )}
        {fb?.kind === 'prüfen' && <p className="text-muted">Zug wird geprüft …</p>}
        {fb?.kind === 'falsch' && !player.active && (
          <CoachNote tone="bad" title={fb.same ? 'Das war dein Zug aus der Partie' : `Das hilft nicht: ${moveWords(fb.move)}`} line="falsch" seed={`${at}${fb.move.san}`}>
            {ref.state?.reply && <p><b>Der Gegner antwortet:</b> {moveWords(ref.state.reply)}</p>}
            {ref.state?.verdict && main(withoutSolution(verdictText(ref.state.verdict)))}
          </CoachNote>
        )}
        {fb?.kind === 'richtig' && !player.active && (
          <CoachNote tone="good" title={`Gut: ${moveWords(fb.move)}`} line={retry.hint ? 'hilfe' : 'richtig'} seed={`${id}:${at}`}>
            {best && fb.move.san !== best.san && !fb.move.san.endsWith('#') && !asGood(fb.move) && <p>Noch etwas besser: {moveWords(best)}</p>}
            {main(c.better?.why ?? [])}
          </CoachNote>
        )}
        {player.panel}
        {solved && c.better
          ? buttons(!player.active && <Button onClick={() => player.start({ title: 'Mit dem besseren Zug', fen: cur.before, moves: c.better!.pv })}>▶ Zeigen</Button>)
          : fb?.kind !== 'prüfen' && buttons(
              <>
                {!retry.hint && !wrong && <Button onClick={() => setRetry({ ...retry, hint: true })}>Hinweis</Button>}
                <Button onClick={() => { clean(); setShowBest(true) }}>Bester Zug</Button>
              </>,
              wrong ? <Button variant="primary" className="flex-1" onClick={again}>Noch einmal versuchen</Button> : <Button variant="ghost" onClick={clean}>Zurück</Button>,
            )}
      </>
    )
  } else if (showBest && cur && c?.better) {
    const b = c.better
    board = <Board fen={b.move.after} orientation={me} lastMove={[b.move.from, b.move.to]} arrows={[{ from: b.move.from, to: b.move.to, color: 'green' }]} badge={{ square: b.move.to, cls: 'best' }} {...player.board} />
    body = (
      <>
        {!player.active && (
          <CoachNote tone="good" icon={CLASS_INFO.best.mark} title={`${c.mine ? 'Besser' : 'Besser für den Gegner'}: ${moveWords(b.move)}`} seed={`${id}:${at}`}>
            {b.why.length ? main(b.why) : <p>Sieh dir an, wie es weitergeht.</p>}
          </CoachNote>
        )}
        {player.panel}
        {buttons(!player.active && <><Button onClick={() => player.start({ title: 'So wäre es besser gegangen', fen: cur.before, moves: b.pv })}>▶ Zeigen</Button><Button onClick={() => setShowBest(false)}>Zurück</Button></>)}
      </>
    )
  } else {
    const reply = c?.isError && c.reply
    const arrows: Arrow[] = reply ? [{ from: reply.from, to: reply.to, color: reply.color === me ? 'green' : 'red' }] : []
    const tone: Tone = !c ? 'info' : c.mine ? ({ top: 'good', good: 'good', warn: 'warn', bad: 'bad', muted: 'info' } as const)[CLASS_INFO[c.cls].tone] : 'info'
    board = <Board fen={fen} orientation={me} lastMove={cur ? [cur.from, cur.to] : null} arrows={arrows} badge={cur && c && !player.active ? { square: cur.to, cls: c.cls } : undefined} {...player.board} />
    body = (
      <>
        {!cur && !walking && <CoachSays line={null} seed={id}><p className="font-bold">Das ist der Anfang der Partie.</p></CoachSays>}
        {cur && c && !player.active && (
          <CoachNote tone={tone} icon={CLASS_INFO[c.cls].mark} title={`${c.mine ? 'Du' : 'Gegner'}: ${moveWords(cur)}`} seed={`${id}:${at}`} mood={c.mine ? undefined : 'normal'}>
            <p><b>{slip?.worse && c.cls === 'book' ? 'Das war etwas ungenau.' : c.verdict}</b></p>
            {!(slip && !c.isError) && main(withoutSolution(c.why, c.cls === 'miss'))}
            {slip && <p>{slip.learned ? 'Gelernt hast du hier' : 'Die Theorie spielt hier'}: <b>{moveWords(tryMove(cur.before, slip.san)!)}</b>. {slip.worse ? slip.why : 'Dein Zug geht aber auch.'}</p>}
          </CoachNote>
        )}
        {player.panel}
        {!player.active && (
          <Actions steady>
            {/* oben: was zu diesem Zug gehört, unten: immer dieselben Knöpfe an derselben Stelle */}
            <div className="flex min-h-12! min-w-full gap-2">
              {slip && <Button className={small} onClick={() => { hush(); player.start({ title: 'So geht die Theorie weiter', fen: cur!.before, moves: slip.line }) }}>★ Theorie zeigen</Button>}
              {!slip && c?.better && <Button className={small} onClick={() => { hush(); setShowBest(true) }}>★ Bester Zug</Button>}
              {!slip && c?.better && c.mine && <Button className={small} onClick={() => { hush(); setRetry({ hint: false, fb: null }) }}>↻ Noch einmal</Button>}
              {c && (c.isError || stop?.kind === 'glanz') && c.pv.length > 0 && <Button className={small} onClick={() => player.start({ title: c.isError ? 'Darum war der Zug schlecht' : 'So geht es wahrscheinlich weiter', fen, moves: c.pv })}>▶ Warum?</Button>}
              {slip && <LinkButton className={small} to={practiceLink(id)}>Üben</LinkButton>}
              {!c?.better && stop?.kind !== 'glanz' && !slip && <LinkButton className={small} to={`/analyse?fen=${encodeURIComponent(fen)}&seite=${me}&partie=${encodeURIComponent(id)}&zug=${at}`}>Ausprobieren</LinkButton>}
            </div>
            <Button aria-label="Zug zurück" className="max-w-16 px-0! text-xl!" disabled={at === 0 || walking} onClick={() => go(at - 1)}>◀</Button>
            <Button variant="primary" className="text-lg!" onClick={next}>{at < moves.length ? 'Weiter' : 'Zum Abschluss'}</Button>
            {upcoming && <Button className="max-w-28 gap-1.5 px-1.5! text-left text-sm! leading-tight" onClick={skip}><SkipIcon />Wichtiger Moment</Button>}
          </Actions>
        )}
      </>
    )
  }
  return (
    <BoardLayout top={top} board={<BoardWithEval value={bar} orientation={me}>{board}</BoardWithEval>}>
      {!ended && !retry && !showBest && !player.active && <MoveStrip moves={moves} ply={at} onSelect={go} classes={report.classes} arrows={false} />}
      {body}
    </BoardLayout>
  )
}
