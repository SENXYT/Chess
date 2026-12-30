import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { EvalChart } from '../components/Charts'
import { CoachSays, useCoach } from '../components/Coach'
import { ClassBadge } from '../components/Moves'
import { TheoryNote } from '../components/Theorie'
import { BackLink, Button, Fold, LinkButton, Loading, Panel } from '../components/ui'
import { gameAccuracy, gameMoves, queueGames } from '../lib/analysis'
import { colorName } from '../lib/chess'
import { coachById, gameStory, outcomeText, resultOf } from '../lib/coach'
import { db, type MoveClass } from '../lib/db'
import { CLASS_INFO, CLASS_ORDER, scoreOf, winPercent } from '../lib/eval'
import { deleteGames } from '../lib/sync'

const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`)

/** Übersicht einer Partie: Wie gut haben beide gespielt? Die Züge selbst sieht man in „Partie durchgehen“. */
export default function GameDetail() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const coach = useCoach()
  const g = useLiveQuery(async () => (await db.games.get(id)) ?? null, [id])
  const [confirm, setConfirm] = useState(false)
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const story = useMemo(() => (g?.report ? gameStory({ ...g, report: g.report }, moves) : null), [g, moves])
  if (g === undefined) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const r = g.report
  const me = g.myColor
  const acc = r && gameAccuracy({ ...g, report: r })
  const walk = `/partien/${encodeURIComponent(g.id)}/durchgehen`
  /** Alle Züge dieser Art von einer Seite */
  const hits = (c: MoveClass, mine: boolean) => r!.classes.flatMap((x, i) => (x === c && (moves[i]!.color === me) === mine ? [i] : []))
  const swap = async () => {
    // Andere Seite: Auswertung neu aus den gespeicherten Bewertungen ableiten
    await db.cards.where('id').startsWith(`mi:${g.id}:`).delete()
    await db.games.update(g.id, { myColor: me === 'w' ? 'b' : 'w', report: undefined, state: 'pending', reviewedAt: undefined })
    if (g.state !== 'pending') await queueGames([g.id])
  }
  const big = 'text-center text-2xl font-bold tabular-nums'

  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-12 lg:px-16">
      <header className="flex min-h-15 items-center gap-2 py-2">
        <BackLink to="/partien" />
        <div className="min-w-0 flex-1"><h1 className="truncate font-bold">{g.white} – {g.black}</h1><p className="truncate text-sm text-muted">{outcomeText(story?.result ?? resultOf(g), me)}</p></div>
      </header>
      {g.state === 'running' && <AnalysisStatus />}
      {g.state === 'pending' && <Button variant="primary" className="w-full" onClick={() => void queueGames([g.id])}>Partie analysieren</Button>}
      {r && story && (
        <div className="grid gap-5 lg:grid-cols-2 lg:gap-x-16">
          <section aria-label="So habt ihr gespielt">
            <table className="w-full">
              <thead>
                <tr>
                  <th><span className="sr-only">Art</span></th>
                  <th className="w-20 pb-1 text-sm font-semibold sm:w-24">Du</th>
                  <th className="w-20 pb-1 text-sm font-semibold text-muted sm:w-24">Gegner</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <th className="py-2.5 text-left font-semibold">Gespielt wie Elo</th>
                  <td className={big}>{r.elo?.mine ?? '–'}</td>
                  <td className={`${big} text-muted`}>{r.elo?.opponent ?? '–'}</td>
                </tr>
                <tr className="border-t border-line">
                  <th className="py-2.5 text-left font-semibold">Genauigkeit<span className="block text-sm font-normal text-muted">{acc!.real ? 'von Chess.com' : 'geschätzt'}</span></th>
                  <td className={big}>{pct(acc!.mine)}</td>
                  <td className={`${big} text-muted`}>{pct(acc!.opponent)}</td>
                </tr>
                {CLASS_ORDER.map((c) => {
                  const both = [hits(c, true), hits(c, false)]
                  if (!both[0]!.length && !both[1]!.length) return null
                  return (
                    <tr key={c} className="border-t border-line">
                      <th className="text-left font-normal"><span className="flex items-center gap-2.5"><ClassBadge c={c} />{CLASS_INFO[c].name}</span></th>
                      {both.map((h, j) => (
                        <td key={j} className="text-center">
                          {h.length ? <button className="min-h-11 w-full rounded-lg text-lg font-bold tabular-nums hover:bg-sunken" aria-label={`${CLASS_INFO[c].name}, ${j ? 'Gegner' : 'du'}: ${h.length}. Zug ansehen`} onClick={() => nav(`${walk}?zug=${h[0]! + 1}`)}>{h.length}</button> : <span className="text-muted">0</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
          <div className="flex flex-col gap-5">
            <div className="sticky bottom-0 z-10 -mx-6 bg-bg px-6 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 lg:static lg:order-2 lg:m-0 lg:p-0">
              <LinkButton variant="primary" className="min-h-14 w-full !text-lg" to={walk}>{coach ? `Mit ${coachById(coach).name} durchgehen` : 'Partie durchgehen'}</LinkButton>
            </div>
            <div className="lg:order-1">
              <CoachSays once line={story.result} seed={g.id} mood={story.result === 'gewonnen' ? 'froh' : 'normal'}>
                {story.facts.slice(-1).map((t) => <p key={t}>{t}</p>)}
              </CoachSays>
            </div>
            <div className="lg:order-3"><TheoryNote g={g} moves={moves} walk={walk} /></div>
            <div className="lg:order-4">
              <Panel title="Wer stand wann besser?">
                <EvalChart wins={g.evals.map((e) => winPercent(scoreOf(e)))} ply={(story.key ?? -1) + 1} onSelect={(n) => nav(`${walk}?zug=${n}`)} moments={r.moments.map((m) => ({ ply: m.ply, bad: m.cls === 'blunder', label: CLASS_INFO[m.cls].mark }))} />
              </Panel>
              {r.moments.length > 0 && <LinkButton className="w-full" to={`/partien/fehler?partie=${encodeURIComponent(g.id)}`}>{r.moments.length === 1 ? 'Den Fehler' : `${r.moments.length} Fehler`} selbst verbessern</LinkButton>}
            </div>
          </div>
        </div>
      )}
      <div className="mt-6 border-b border-line">
        {r && (
          <Fold title="Was bedeuten die Zahlen?">
            <ul className="space-y-1">{CLASS_ORDER.filter((c) => r.classes.includes(c)).map((c) => <li key={c}><b>{CLASS_INFO[c].name}:</b> {CLASS_INFO[c].what}</li>)}</ul>
            <p className="mt-3">Was als Fehler zählt, richtet sich nach deiner Spielstärke. Kleinigkeiten zählen am Anfang nicht.</p>
            <p className="mt-3"><b>Gespielt wie Elo:</b> Geschätzt. Ausgangspunkt ist {me === 'w' ? (g.whiteElo ? 'deine Wertung' : 'deine letzte bekannte Wertung') : g.blackElo ? 'deine Wertung' : 'deine letzte bekannte Wertung'}. Warst du genauer als andere auf deinem Niveau, steigt die Zahl, sonst sinkt sie. Verglichen wird mit 12 649 echten Partien von Lichess.</p>
            <p className="mt-3"><b>Genauigkeit:</b> {acc!.real ? 'Der echte Wert von Chess.com.' : 'Geschätzt, angepasst an echte Partien von Chess.com. Dort kann der Wert um einige Punkte abweichen, denn die genaue Rechnung ist geheim. Hast du die Partie bei Chess.com ausgewertet, übernehmen wir den Wert von dort von selbst.'}{r.lichess?.mine !== null && r.lichess ? ` Lichess würde etwa ${pct(r.lichess.mine)} (Gegner ${pct(r.lichess.opponent)}) anzeigen.` : ''}</p>
          </Fold>
        )}
        <Fold title="Mehr">
          <div className="flex flex-wrap items-center gap-2">
            {g.source === 'pgn' && <Button onClick={() => void swap()}>Ich war {colorName(me === 'w' ? 'b' : 'w')}</Button>}
            {confirm ? (
              <Button variant="danger" onClick={async () => { await deleteGames(db, [g.id]); nav('/partien') }}>Wirklich löschen</Button>
            ) : (
              <Button variant="ghost" onClick={() => setConfirm(true)}>Partie löschen</Button>
            )}
            {g.url && <a className="inline-flex min-h-11 items-center font-semibold text-accent underline" href={g.url} target="_blank" rel="noreferrer">Im Original ansehen</a>}
          </div>
        </Fold>
      </div>
    </div>
  )
}
