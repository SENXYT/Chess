import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Board } from '../components/Board'
import { CoachNote, CoachSays, useCoach } from '../components/Coach'
import { useLinePlayer } from '../components/LinePlayer'
import { MistakeRun } from '../components/MistakeRun'
import { useKeys } from '../components/useKeys'
import { Bar, BoardLayout, Button, LinkButton, Loading, Panel } from '../components/ui'
import { gameMoves, mistakesOf, queueGames } from '../lib/analysis'
import { START_FEN, tryMove, uciOf } from '../lib/chess'
import { gameStory } from '../lib/coach'
import { db } from '../lib/db'
import { CLASS_INFO } from '../lib/eval'
import { explainGood } from '../lib/explain'
import { lessonOf, reviewStops } from '../lib/review'
import { saveSettings, useSettings } from '../lib/settings'
import { hush, prepareVoice } from '../lib/stimme'
import { play } from '../lib/sound'
import { moveWords } from '../lib/words'

/** Der Coach geht die eigene Partie durch: Er läuft zu jeder wichtigen Stelle, fragt nach und erklärt. */
export default function Review() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const coach = useCoach()
  const s = useSettings()
  const g = useLiveQuery(async () => (await db.games.get(id)) ?? null, [id])
  const [at, setAt] = useState(0)
  /** so viele Halbzüge stehen gerade auf dem Brett */
  const [ply, setPly] = useState(0)
  const [found, setFound] = useState(0)
  const report = g?.state === 'done' ? g.report : undefined
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const stops = useMemo(() => (g && report ? reviewStops({ ...g, report }, moves) : []), [g?.id, report, moves])
  const stop = stops[at]
  const target = !stop || stop.kind === 'start' ? 0 : stop.kind === 'ende' ? moves.length : stop.kind === 'fehler' ? stop.ply : stop.ply + 1
  const walking = ply < target
  const player = useLinePlayer(g?.myColor ?? 'w', at)

  useEffect(() => { if (coach && s?.voice !== 'tippen') void prepareVoice(coach) }, [coach, s?.voice])
  useEffect(() => { if (g && (g.state === 'pending')) void queueGames([g.id]) }, [g?.id])
  // Der Coach läuft die Züge bis zur nächsten Stelle ab, höchstens etwa vier Sekunden lang
  useEffect(() => {
    if (!walking) return
    const t = setTimeout(() => {
      if (ply + 1 === target) play(moves[ply]!.captured ? 'capture' : 'move')
      setPly(ply + 1)
    }, Math.min(450, 4000 / Math.max(1, target - ply + 4)))
    return () => clearTimeout(t)
  }, [ply, target, walking])
  useEffect(() => { if (stop?.kind === 'ende') void db.games.update(id, { reviewedAt: Date.now() }) }, [stop?.kind, id])

  const next = () => { hush(); player.stop(); setPly(target); setAt((n) => Math.min(stops.length - 1, n + 1)) }
  const home = `/partien/${encodeURIComponent(id)}`
  const exit = () => nav(home)
  const plain = stop && stop.kind !== 'fehler' && stop.kind !== 'ende' && !walking && !player.active
  useKeys({ Enter: plain ? next : undefined, Space: plain ? next : undefined })
  if (g === undefined || !s) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const me = g.myColor
  const progress = (
    <>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{g.white} – {g.black}</p>
        <Bar label="Fortschritt" value={stops.length ? at / (stops.length - 1) : 0} />
      </div>
      {coach && (
        <button type="button" role="switch" aria-checked={s.voice !== 'tippen'} aria-label="Coach spricht" onClick={() => { hush(); void saveSettings({ voice: s.voice === 'tippen' ? 'partie' : 'tippen' }) }} className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-sunken">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={s.voice === 'tippen' ? 'M4 9v6h4l5 4V5L8 9zM17 9.500l5 5M22 9.500l-5 5' : 'M4 9v6h4l5 4V5L8 9zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8.500 8.500 0 0 1 0 11'} /></svg>
        </button>
      )}
    </>
  )
  const cur = ply > 0 ? moves[ply - 1]! : null
  const fen = cur?.after ?? g.startFen ?? START_FEN
  const wait = !report || !stop

  if (!wait && stop.kind === 'fehler' && !walking) {
    const x = mistakesOf({ ...g, report }, moves).find((m) => m.data.ply === stop.ply)!
    const m = moves[stop.ply]!
    return (
      <MistakeRun
        key={x.id}
        cards={[{ id: x.id, mistake: x.data }]}
        title=""
        talk={{
          progress,
          ask: (
            <CoachSays talk line="frage" seed={x.id}>
              <p>Zug {m.before.split(' ')[5]}: Finde einen besseren Zug.</p>
              <p className="text-muted">Der rote Pfeil zeigt deinen Zug aus der Partie: {moveWords(m)}.</p>
            </CoachSays>
          ),
        }}
        onExit={exit}
        onDone={(r) => { setFound((n) => n + r.solved); next() }}
      />
    )
  }

  let body: ReactNode = null
  if (wait) {
    body = (
      <>
        <CoachSays line={null} seed={id}><p className="font-bold">Deine Partie wird noch durchgerechnet. Gleich geht es los.</p></CoachSays>
        <AnalysisStatus />
      </>
    )
  } else if (walking) {
    body = <><p className="text-muted">Weiter in der Partie …</p><Button className="self-start" onClick={() => setPly(target)}>Überspringen</Button></>
  } else if (stop.kind === 'start') {
    const story = gameStory({ ...g, report }, moves)
    const n = stops.length - 2
    body = (
      <>
        <CoachSays talk line="durchgang" seed={id}>
          {/* Der letzte Satz verrät den teuersten Zug. Den soll man gleich selbst finden. */}
          {(report.moments.length ? story.facts.slice(0, -1) : story.facts).map((t) => <p key={t}>{t}</p>)}
          <p>{n === 0 ? 'Besondere Stellen gab es keine.' : n === 1 ? 'Eine Stelle sehen wir uns genauer an.' : `${n} Stellen sehen wir uns genauer an.`}</p>
        </CoachSays>
        <Button variant="primary" className="min-h-14 !text-lg" onClick={next}>Los geht’s</Button>
      </>
    )
  } else if (stop.kind === 'ende') {
    const lesson = lessonOf(report)
    const asked = stops.filter((x) => x.kind === 'fehler').length
    body = (
      <>
        <CoachSays talk line={asked ? 'abschied' : 'fehlerfrei'} seed={id} mood="froh" also={lesson ? [lesson.theme.tip] : undefined}>
          {asked > 0 && <p>{asked === 1 ? (found ? 'Den besseren Zug hast du selbst gefunden.' : 'Den besseren Zug kennst du jetzt.') : found === asked ? `Du hast alle ${asked} besseren Züge selbst gefunden.` : found ? `Du hast ${found} von ${asked} besseren Zügen selbst gefunden.` : 'Die besseren Züge kennst du jetzt.'}</p>}
        </CoachSays>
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
  } else {
    const m = moves[stop.ply]!
    const pv = g.evals[stop.ply + 1]?.pv ?? []
    const c = report.classes[stop.ply]!
    const why = explainGood(m.before, [uciOf(m), ...pv], null, me)
    body = (
      <>
        {player.panel}
        {!player.active && stop.kind === 'eroeffnung' && (
          <CoachNote talk tone="info" title="Hier hast du deine gelernte Eröffnung verlassen">
            <p>Gelernt hast du: {report.bookExpected.map((x) => tryMove(m.before, x)).filter((x) => !!x).map(moveWords).join(' oder ')}. Gespielt hast du: {moveWords(m)}.</p>
          </CoachNote>
        )}
        {!player.active && stop.kind !== 'eroeffnung' && (
          <CoachNote talk tone="good" icon={CLASS_INFO[c].mark} title={`Du: ${moveWords(m)}`} line={stop.kind} seed={id + stop.ply}>
            {stop.kind === 'genutzt' && <p>Der Gegner hat hier einen schweren Fehler gemacht.</p>}
            {why.map((t) => <p key={t}>{t}</p>)}
          </CoachNote>
        )}
        {!player.active && (
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" className="flex-1" onClick={next}>Weiter</Button>
            {pv.length > 0 && stop.kind !== 'eroeffnung' && <Button onClick={() => player.start({ title: 'So geht es wahrscheinlich weiter', fen: m.after, moves: pv })}>▶ Wie geht es weiter?</Button>}
          </div>
        )}
      </>
    )
  }
  return (
    <BoardLayout
      top={<><Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={exit}>✕</Button>{progress}</>}
      board={
        <Board
          fen={fen}
          orientation={me}
          lastMove={cur ? [cur.from, cur.to] : null}
          badge={plain && stop.kind !== 'start' && cur ? { square: cur.to, cls: report!.classes[stop.ply]! } : undefined}
          {...player.board}
        />
      }
    >
      {body}
    </BoardLayout>
  )
}
