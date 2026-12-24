import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Board, type Arrow } from '../components/Board'
import { EvalChart } from '../components/Charts'
import { CoachNote, CoachSays, useCoach } from '../components/Coach'
import { EvalBar } from '../components/EvalBar'
import { useLinePlayer } from '../components/LinePlayer'
import { ClassBadge, MoveList } from '../components/Moves'
import { useKeys } from '../components/useKeys'
import { BackLink, BoardLayout, Button, Fold, LinkButton, Loading, Note, Panel, Segmented, type Tone } from '../components/ui'
import { openingById } from '../data/openings'
import { gameMoves, queueGames } from '../lib/analysis'
import { colorName, START_FEN, tryMove, uciOf } from '../lib/chess'
import { coachById, gameStory, outcomeText, resultOf, sayMove } from '../lib/coach'
import { db, type MoveClass } from '../lib/db'
import { CLASS_INFO, CLASS_ORDER, forColor, isErrorClass, scoreOf, winPercent } from '../lib/eval'
import { explainGood, explainMistake } from '../lib/explain'
import { deleteGames } from '../lib/sync'
import { moveWords } from '../lib/words'

type View = 'ueberblick' | 'zuege' | 'zahlen'
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`)

export default function GameDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const coach = useCoach()
  const g = useLiveQuery(async () => (await db.games.get(id ?? '')) ?? null, [id])
  /** null = noch nichts gewählt: Der Überblick zeigt dann den wichtigsten Moment. */
  const [chosen, setPly] = useState<number | null>(null)
  const [view, setView] = useState<View>('ueberblick')
  const [confirm, setConfirm] = useState(false)
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const story = useMemo(() => (g?.report ? gameStory({ ...g, report: g.report }, moves) : null), [g, moves])
  const ply = chosen ?? (story && story.key !== null ? story.key + 1 : 0)
  const go = (n: number) => { setPly(Math.max(0, Math.min(moves.length, n))); setView('zuege') }
  const player = useLinePlayer(g?.myColor ?? 'w', `${g?.id}:${ply}`)
  useKeys({ ArrowLeft: () => go(ply - 1), ArrowRight: () => go(ply + 1), Home: () => go(0), End: () => go(moves.length) })
  if (g === undefined) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const start = g.startFen ?? START_FEN
  const cur = ply > 0 ? moves[ply - 1]! : null
  const fen = cur?.after ?? start
  const r = g.report
  const cls = r && cur ? r.classes[ply - 1]! : null
  const me = g.myColor
  const evBefore = ply > 0 ? g.evals[ply - 1] : undefined
  const evNow = g.evals[ply]
  const isError = isErrorClass(cls) || cls === 'inaccuracy'
  const best = evBefore?.best ? tryMove(cur!.before, evBefore.best) : null
  const better = isError && best && best.san !== cur!.san ? best : null
  const reply = evNow?.best ? tryMove(fen, evNow.best) : null
  // Grün = das wäre besser gewesen, Rot = so antwortet der andere darauf
  const arrows: Arrow[] = [
    ...(better ? [{ from: better.from, to: better.to, color: 'green' as const }] : []),
    ...(isError && reply ? [{ from: reply.from, to: reply.to, color: 'red' as const }] : []),
  ]
  const bad = isError && cur && evBefore && evNow
    ? explainMistake({ fen: cur.before, played: uciOf(cur), bestPv: evBefore.pv, replyPv: evNow.pv, before: forColor(scoreOf(evBefore), cur.color), after: forColor(scoreOf(evNow), cur.color), me }).text
    : []
  const why = better ? explainGood(cur!.before, evBefore!.pv, forColor(scoreOf(evBefore!), cur!.color), me) : []
  const good = cur && cls && !isError ? explainGood(cur.before, [uciOf(cur), ...(evNow?.pv ?? [])], null, me) : []
  const chance = (e: typeof evNow) => Math.round(winPercent(forColor(scoreOf(e!), me)))
  const who = cur?.color === me ? 'Du' : 'Gegner'
  const tab: View = r ? view : 'zuege'
  const errors = [...(r?.moments ?? [])].sort((a, b) => r!.losses[b.ply]! - r!.losses[a.ply]!).slice(0, 3).sort((a, b) => a.ply - b.ply)
  const mineIs = (c: MoveClass) => r?.classes.findIndex((x, i) => x === c && moves[i]!.color === me) ?? -1
  const top = mineIs('brilliant') >= 0 ? mineIs('brilliant') : mineIs('great')
  /** Springt zum nächsten Zug dieser Art; nach dem letzten wieder von vorn. */
  const jumpTo = (c: MoveClass, mine: boolean) => {
    const hits = r!.classes.flatMap((x, i) => (x === c && (moves[i]!.color === me) === mine ? [i + 1] : []))
    go(hits.find((p) => p > ply) ?? hits[0]!)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const jump = (dir: 1 | -1) => {
    const list = (r?.moments ?? []).map((m) => m.ply + 1)
    const t = dir === 1 ? list.find((p) => p > ply) : [...list].reverse().find((p) => p < ply)
    if (t !== undefined) go(t)
  }
  const swap = async () => {
    // Andere Seite: Auswertung neu aus den gespeicherten Bewertungen ableiten
    await db.cards.where('id').startsWith(`mi:${g.id}:`).delete()
    await db.games.update(g.id, { myColor: g.myColor === 'w' ? 'b' : 'w', report: undefined, state: 'pending', reviewedAt: undefined })
    if (g.state !== 'pending') await queueGames([g.id])
  }

  return (
    <BoardLayout
      top={<><BackLink to="/partien" /><div className="min-w-0 flex-1"><h1 className="truncate font-bold">{g.white} – {g.black}</h1><p className="truncate text-sm text-muted">{outcomeText(story?.result ?? resultOf(g), g.myColor)}{g.openingName ? `, ${g.openingName}` : ''}</p></div></>}
      board={
        <Board
          fen={fen}
          orientation={me}
          lastMove={cur ? [cur.from, cur.to] : null}
          arrows={arrows}
          badge={cur && cls && !player.active ? { square: cur.to, cls } : undefined}
          {...player.board}
        />
      }
    >
      {player.panel}
      {g.state === 'running' && <AnalysisStatus />}
      {g.state === 'pending' && <Button variant="primary" onClick={() => void queueGames([g.id])}>Partie analysieren</Button>}
      {r && !player.active && <Segmented<View> label="Ansicht" value={tab} onChange={setView} options={[{ value: 'ueberblick', label: 'Überblick' }, { value: 'zuege', label: 'Zug für Zug' }, { value: 'zahlen', label: 'Zahlen' }]} />}
      {r && story && tab === 'ueberblick' && (
        <>
          <CoachSays once line={story.result} seed={g.id} mood={story.result === 'gewonnen' ? 'froh' : 'normal'}>
            {story.facts.map((t) => <p key={t}>{t}</p>)}
          </CoachSays>
          <dl className="grid grid-cols-2 rounded-lg bg-surface py-3 text-center">
            <div><dd className="display text-4xl font-extrabold tabular-nums">{pct(r.accuracy)}</dd><dt className="text-sm text-muted">deine Genauigkeit</dt></div>
            <div className="border-l-2 border-line"><dd className="display text-4xl font-extrabold tabular-nums text-muted">{pct(r.opponentAccuracy)}</dd><dt className="text-sm text-muted">Gegner</dt></div>
          </dl>
          <LinkButton variant="primary" className="min-h-14 !text-lg" to={`/partien/${encodeURIComponent(g.id)}/durchgehen`}>{coach ? `Mit ${coachById(coach).name} durchgehen` : 'Partie durchgehen'}</LinkButton>
          {r.moments.length > 0 && <LinkButton to={`/partien/fehler?partie=${encodeURIComponent(g.id)}`}>{r.moments.length === 1 ? 'Den Fehler' : `${r.moments.length} Fehler`} selbst verbessern</LinkButton>}
          {(errors.length > 0 || top >= 0) && (
            <Panel title="Die wichtigsten Momente">
              <div className="grid grid-cols-1 gap-1">
                {[...errors.map((m) => m.ply), ...(top >= 0 ? [top] : [])].sort((a, b) => a - b).map((p) => (
                  <button key={p} onClick={() => go(p + 1)} className="flex min-h-12 items-center gap-3 rounded-lg px-2 text-left hover:bg-accent-soft">
                    <ClassBadge c={r.classes[p]!} />
                    <span className="min-w-0 flex-1"><b>{CLASS_INFO[r.classes[p]!].name}:</b> {moveWords(moves[p]!)}</span>
                    <span className="shrink-0 text-sm text-muted">Zug {moves[p]!.before.split(' ')[5]}</span>
                  </button>
                ))}
              </div>
            </Panel>
          )}
          <Panel title="Wer stand wann besser?">
          <EvalChart wins={g.evals.map((e) => winPercent(scoreOf(e)))} ply={ply} onSelect={go} moments={r.moments.map((m) => ({ ply: m.ply, bad: m.cls === 'blunder', label: CLASS_INFO[m.cls].mark }))} />
          </Panel>
        </>
      )}
      {!player.active && tab === 'zuege' && (
        <>
          {evNow && <EvalBar score={ply === moves.length && !evNow.best && Math.abs(evNow.cp ?? 0) === 10_000 ? { cp: null, mate: evNow.cp! > 0 ? 1 : -1 } : scoreOf(evNow)} />}
          <div className="grid grid-cols-4 gap-2">
            <Button aria-label="Voriger Fehler" disabled={!r?.moments.some((m) => m.ply + 1 < ply)} onClick={() => jump(-1)}>⏮ ??</Button>
            <Button aria-label="Zug zurück" disabled={ply === 0} onClick={() => go(ply - 1)}>◀</Button>
            <Button aria-label="Zug vor" disabled={ply === moves.length} onClick={() => go(ply + 1)}>▶</Button>
            <Button aria-label="Nächster Fehler" disabled={!r?.moments.some((m) => m.ply + 1 > ply)} onClick={() => jump(1)}>?? ⏭</Button>
          </div>
          {cur && cls && (
            <CoachNote tone={{ top: 'good', good: 'good', warn: 'warn', bad: cur.color === me ? 'bad' : 'info', muted: 'info' }[CLASS_INFO[cls].tone] as Tone} icon={CLASS_INFO[cls].mark} title={`${who}: ${moveWords(cur)}`} line={sayMove(cls, cur.color === me)} seed={ply} mood={cur.color === me ? undefined : 'normal'}>
              <p><b>{CLASS_INFO[cls].name}.</b> {isError ? '' : CLASS_INFO[cls].what}{cls === 'brilliant' && ' Drück auf „Wie geht es weiter?“, dann siehst du, warum.'}</p>
              {bad.map((t) => <p key={t}>{t}</p>)}
              {good.map((t) => <p key={t}>{t}</p>)}
              {isError && bad.length === 0 && evBefore && evNow && <p>{cur.color === me ? 'Deine Gewinnchance fällt' : 'Deine Gewinnchance steigt'} von {chance(evBefore)} % auf {chance(evNow)} %. Einen einzelnen klaren Grund gibt es nicht. Sieh dir an, wie es weitergeht.</p>}
            </CoachNote>
          )}
          {better && (
            <Note tone="good" title={`Besser war: ${moveWords(better)}`}>
              {why.map((t) => <p key={t}>{t}</p>)}
              <p className="text-sm text-muted">Grüner Pfeil: der bessere Zug.{reply ? ` Roter Pfeil: so antwortet ${cur!.color === me ? 'der Gegner' : 'man am besten'} auf den gespielten.` : ''}</p>
            </Note>
          )}
          {evNow && evNow.pv.length > 0 && (
            <div className={`grid grid-cols-1 gap-2 ${better ? 'sm:grid-cols-2' : ''}`}>
              {better && <Button onClick={() => player.start({ title: 'So wäre es besser gegangen', fen: cur!.before, moves: evBefore!.pv })}>▶ Besseren Zug zeigen</Button>}
              <Button onClick={() => player.start({ title: 'So geht es wahrscheinlich weiter', fen, moves: evNow.pv })}>▶ Wie geht es weiter?</Button>
            </div>
          )}
          {r && r.leftBookAt !== null && ply === r.leftBookAt + 1 && cur && (
            <Note tone="info" title="Hier hast du deine gelernte Eröffnung verlassen">
              <p>Gelernt hast du: {r.bookExpected.map((x) => tryMove(cur.before, x)).filter((x) => !!x).map(moveWords).join(' oder ')}{r.openingId ? ` (${openingById(r.openingId)?.name})` : ''}.</p>
            </Note>
          )}
          <MoveList moves={moves} ply={ply} onSelect={go} classes={r?.classes} />
          <LinkButton to={`/analyse?fen=${encodeURIComponent(fen)}&seite=${g.myColor}`}>Stellung auf dem Analysebrett öffnen</LinkButton>
        </>
      )}
      {r && tab === 'zahlen' && !player.active && (
        <>
          <Panel title="Alle Züge nach Art" aside="Antippen zeigt den Zug">
            <table className="w-full">
              <thead>
                <tr className="text-sm text-muted">
                  <th className="text-left font-normal"><span className="sr-only">Art</span></th>
                  <th className="w-20 pb-1 font-semibold">Du</th>
                  <th className="w-20 pb-1 font-semibold">Gegner</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <th className="py-2 text-left font-semibold">Genauigkeit</th>
                  <td className="text-center text-xl font-bold tabular-nums">{pct(r.accuracy)}</td>
                  <td className="text-center text-xl font-bold tabular-nums">{pct(r.opponentAccuracy)}</td>
                </tr>
                {CLASS_ORDER.map((c) => {
                  const n = [true, false].map((mine) => r.classes.filter((x, i) => x === c && (moves[i]!.color === me) === mine).length)
                  if (!n[0] && !n[1]) return null
                  return (
                    <tr key={c} className="border-t border-line">
                      <th className="text-left font-semibold"><span className="flex items-center gap-2 py-1"><ClassBadge c={c} />{CLASS_INFO[c].name}</span></th>
                      {n.map((k, j) => (
                        <td key={j} className="p-0.5 text-center">
                          {k ? <button className="min-h-10 w-full rounded-lg font-bold tabular-nums text-accent underline hover:bg-accent-soft" aria-label={`${CLASS_INFO[c].name}, ${j ? 'Gegner' : 'du'}: ${k}. Zum Zug springen`} onClick={() => jumpTo(c, j === 0)}>{k}</button> : <span className="text-muted">0</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer py-2 font-semibold text-accent">Was bedeutet das?</summary>
              <ul className="space-y-1">{CLASS_ORDER.filter((c) => r.classes.includes(c)).map((c) => <li key={c}><b>{CLASS_INFO[c].name}:</b> {CLASS_INFO[c].what}</li>)}</ul>
              <p className="mt-2 text-muted">Die Genauigkeit ist an echte Chess.com-Partien angepasst. Die genaue Formel hält Chess.com geheim, deshalb kann der Wert dort um einige Punkte abweichen.{r.lichess?.mine !== null && r.lichess ? ` Lichess würde etwa ${pct(r.lichess.mine)} (Gegner ${pct(r.lichess.opponent)}) anzeigen.` : ''}</p>
            </details>
            {r.leftBookAt !== null && <p className="mt-3 text-sm">Gelernte Eröffnung verlassen in <button className="font-semibold text-accent underline" onClick={() => go(r.leftBookAt! + 1)}>Zug {moves[r.leftBookAt]!.before.split(' ')[5]}</button>.</p>}
          </Panel>
        </>
      )}
      {!player.active && (
        <Fold title="Mehr">
          <div className="flex flex-wrap items-center gap-2">
            {g.source === 'pgn' && <Button onClick={() => void swap()}>Ich war {colorName(g.myColor === 'w' ? 'b' : 'w')}</Button>}
            {confirm ? (
              <Button variant="danger" onClick={async () => { await deleteGames(db, [g.id]); nav('/partien') }}>Wirklich löschen</Button>
            ) : (
              <Button variant="ghost" onClick={() => setConfirm(true)}>Partie löschen</Button>
            )}
            {g.url && <a className="inline-flex min-h-11 items-center font-semibold text-accent underline" href={g.url} target="_blank" rel="noreferrer">Im Original ansehen</a>}
          </div>
        </Fold>
      )}
    </BoardLayout>
  )
}
