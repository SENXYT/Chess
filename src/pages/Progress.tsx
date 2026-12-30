import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Spark } from '../components/Charts'
import { CoachSays } from '../components/Coach'
import { Bar, LinkButton, Loading, Page, Panel, Segmented } from '../components/ui'
import { Crop } from '../components/Crop'
import { GABEL, type Picture } from '../data/bilder'
import { openingById } from '../data/openings'
import { THEMES } from '../data/themes'
import type { Say } from '../lib/coach'
import { db } from '../lib/db'
import { MIN_SECONDS } from '../lib/days'
import { mean } from '../lib/eval'
import { loadRepertoire } from '../lib/openings-store'
import { puzzlePicture } from '../lib/picture'
import { themeStats } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import { getSettings } from '../lib/settings'
import { accuracyShown, analysedByDate, byOpening, consistency, ratingByDay } from '../lib/stats'
import { formatDate, streak } from '../lib/time'
import { enoughData, findWeaknesses, MIN_GAMES, MIN_TRIES } from '../lib/weakness'

const de = (n: number, digits = 1) => n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits })
const TooFew = ({ children }: { children: React.ReactNode }) => <p className="text-muted"><b className="text-ink">Noch zu wenig Daten.</b> {children}</p>
const dayLabel = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('de-DE', { day: 'numeric', month: 'short' })

type View = 'ueberblick' | 'partien' | 'taktik' | 'eroeffnungen'

export default function Progress() {
  const [view, setView] = useState<View>('ueberblick')
  const d = useLiveQuery(async () => {
    const [attempts, games, ratings, days, rep, s] = await Promise.all([db.attempts.toArray(), db.games.toArray(), db.ratings.orderBy('at').toArray(), db.days.toArray(), loadRepertoire(), getSettings()])
    const rating = (await currentRating(s.startRating)).rating
    const weak = enoughData(attempts, games) ? findWeaknesses(attempts, games, rating).slice(0, 3) : null
    // Bild zur größten Schwäche: eine eigene Aufgabe, in der genau dieses Motiv vorkam
    const key = weak?.[0]?.kind === 'motif' ? weak[0].key : null
    const own = key ? await db.cards.where('kind').equals('puzzle').filter((c) => !!c.puzzle?.themes.includes(key)).first() : undefined
    const picture: Picture | null = puzzlePicture(own) ?? (key === 'fork' ? GABEL : null)
    return { attempts, games, ratings, days, rep, rating, weak, picture }
  }, [])
  if (!d) return <Loading />
  const now = Date.now()
  const active = d.days.filter((x) => x.planDone || x.seconds >= MIN_SECONDS).map((x) => x.day)
  const c = consistency(d.games)
  const done = analysedByDate(d.games)
  const weak = d.weak
  const rating = ratingByDay(d.ratings)
  const stats = [...themeStats(d.attempts).values()].filter((x) => x.tries >= MIN_TRIES)
  const phase = (p: 'opening' | 'middlegame' | 'endgame') => done.slice(-20).map((g) => g.report!.phaseAccuracy[p]).filter((x): x is number => x !== null)
  const phases = ([['Eröffnung', 'opening'], ['Mittelspiel', 'middlegame'], ['Endspiel', 'endgame']] as const).map(([name, k]) => ({ name, v: phase(k) }))
  const openings = byOpening(d.games, (id) => openingById(id)?.name)
  const reps = d.rep.openings.filter((o) => o.mode === 'lernen' || o.lines.some((l) => l.solid > 0)).map((o) => ({ name: o.def.name, solid: o.lines.reduce((n, l) => n + l.solid, 0), total: o.lines.reduce((n, l) => n + l.total, 0) }))
  const last = done.slice(-30)
  const n = streak(active, now)
  const compare = (a: number, b: number, unit: string) => (Math.abs(a - b) < 0.05 ? `gleich wie in den ${c?.before?.games} davor` : `${a < b ? '↓ besser' : '↑ schlechter'} als in den ${c?.before?.games} davor (${de(b)}${unit})`)

  const trend: Say = !c ? 'wenig' : !c.before ? 'stand' : Math.abs(c.now.blunders - c.before.blunders) < 0.3 ? 'gleich' : c.now.blunders < c.before.blunders ? 'besser' : 'schlechter'
  const top = weak?.[0]
  const first = d.ratings[0]?.rating
  const gain = first === undefined ? 0 : Math.round(d.rating) - Math.round(first)
  const figure = (value: string, label: string, note?: string) => (
    <div>
      <dd className="text-[2rem] font-bold leading-tight tabular-nums">{value}</dd>
      <dt className="leading-snug text-muted">{label}</dt>
      {note && <dd className="text-[0.9375rem] text-muted">{note}</dd>}
    </div>
  )

  return (
    <Page
      title="Ich"
      actions={
        <Link to="/einstellungen" aria-label="Einstellungen" className="-mr-2.5 inline-flex h-11 w-11 items-center justify-center rounded-xl hover:bg-sunken">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5" /></svg>
        </Link>
      }
    >
      <div className="mx-auto max-w-2xl space-y-6 lg:mx-0">
        <Segmented<View> label="Ansicht" value={view} onChange={setView} options={[{ value: 'ueberblick', label: 'Überblick' }, { value: 'partien', label: 'Partien' }, { value: 'taktik', label: 'Taktik' }, { value: 'eroeffnungen', label: 'Eröffnung' }]} />
        {view === 'ueberblick' && (
          <>
            <section>
              <h2 className="text-muted">Taktikwertung</h2>
              <p className="flex flex-wrap items-baseline gap-x-3"><span className="text-[4rem] font-bold leading-none tracking-tight tabular-nums">{Math.round(d.rating)}</span>{rating.length >= 2 && gain !== 0 && <span className={`font-semibold ${gain > 0 ? 'text-good' : 'text-muted'}`}>{Math.abs(gain)} {gain > 0 ? 'mehr' : 'weniger'} seit Beginn</span>}</p>
              {rating.length >= 2 ? <Spark label="Verlauf deiner Taktikwertung" values={rating.slice(-60).map((r) => r.rating)} /> : <p className="mt-3 text-[0.9375rem] text-muted">Der Verlauf erscheint, sobald du an zwei Tagen Aufgaben gelöst hast.</p>}
            </section>
            <dl className="grid grid-cols-2 gap-4">
              {figure(c ? de(c.now.blunders) : '–', 'Patzer pro Partie', c ? undefined : 'Noch zu wenig Daten')}
              {figure(String(active.length), active.length === 1 ? 'Trainingstag' : 'Trainingstage', n >= 2 ? `${n} in Folge` : undefined)}
            </dl>
            <CoachSays once line={trend} seed={done.length} mood={trend === 'besser' ? 'froh' : 'normal'}>
              {c?.before && trend !== 'gleich' && <p>Zuletzt {de(c.now.blunders)} Patzer pro Partie, in den {c.before.games} Partien davor {de(c.before.blunders)}.</p>}
              {!c && <p className="text-muted">Ab {MIN_GAMES} analysierten Partien siehst du hier mehr. Bisher: {done.length}.</p>}
            </CoachSays>
            {top ? (
              <section className="flex items-start gap-4 rounded-2xl bg-sunken p-4">
                {d.picture && <span className="w-28 shrink-0"><Crop picture={d.picture} cols={3} rows={3} className="rounded-lg" /></span>}
                <div className="min-w-0 flex-1">
                  <p className="text-[0.9375rem] text-muted">Das bringt dir am meisten</p>
                  <h2 className="text-xl font-semibold leading-snug">{top.title}</h2>
                  <p className="mb-3 mt-1 text-[0.9375rem] leading-snug text-muted">{top.why}</p>
                  <LinkButton to={top.to} variant="primary">Jetzt trainieren</LinkButton>
                </div>
              </section>
            ) : (
              <section className="rounded-2xl bg-sunken p-5">
                <h2 className="text-xl font-semibold leading-snug">Dein nächster Schritt</h2>
                <p className="mb-4 mt-1 text-muted">{weak ? 'Im Moment fällt nichts deutlich ab. Mach mit dem Tagesplan weiter.' : `Um deine größte Schwäche zu finden, braucht die App etwa 30 gelöste Aufgaben oder ${MIN_GAMES} analysierte Partien.`}</p>
                <LinkButton to="/" variant="primary">Zum Tagesplan</LinkButton>
              </section>
            )}
          </>
        )}
        {view === 'partien' && (
          <>
        <Panel title="Beständigkeit">
          {!c ? (
            <TooFew>Ab {MIN_GAMES} analysierten Partien siehst du hier, wie viele Patzer du pro Partie machst und wie stark dein Spiel schwankt. Bisher: {done.length}.</TooFew>
          ) : (
            <>
              <dl className="mb-4 grid gap-4 sm:grid-cols-2">
                <div><dt className="text-muted">Patzer pro Partie</dt><dd><span className="text-4xl font-bold tabular-nums">{de(c.now.blunders)}</span>{c.before && <span className="block text-sm">{compare(c.now.blunders, c.before.blunders, '')}</span>}</dd></div>
                <div><dt className="text-muted">Schwankung der Genauigkeit</dt><dd><span className="text-4xl font-bold tabular-nums">± {de(c.now.spread)}</span><span className="block text-sm">Punkte um {Math.round(c.now.accuracy)} %{c.before && `, ${compare(c.now.spread, c.before.spread, '')}`}</span></dd></div>
              </dl>
              <div className="grid grid-cols-1 gap-6 ">
                <LineChart title="Patzer je Partie" min={0} max={Math.max(4, ...last.map((g) => g.report!.blunders))} points={last.map((g) => ({ label: formatDate(g.at), y: g.report!.blunders }))} format={(y) => String(Math.round(y))} />
                <LineChart title="Genauigkeit je Partie" min={0} max={100} band={{ from: Math.max(0, c.now.accuracy - c.now.spread), to: Math.min(100, c.now.accuracy + c.now.spread), label: 'übliche Schwankung' }} points={last.map((g) => ({ label: formatDate(g.at), y: accuracyShown(g) }))} format={(y) => `${Math.round(y)} %`} />
              </div>
              <p className="mt-2 text-sm text-muted">Berechnet aus deinen letzten {c.now.games} analysierten Partien. Weniger Patzer und kleinere Schwankungen bringen auf deinem Niveau am meisten.</p>
            </>
          )}
        </Panel>

        <Panel title="Genauigkeit je Partiephase">
          {done.length < MIN_GAMES ? <TooFew>Dafür braucht es {MIN_GAMES} analysierte Partien.</TooFew> : (
            <ul className="space-y-3">
              {phases.map((p) => (
                <li key={p.name}>
                  <div className="mb-1 flex justify-between"><span className="font-semibold">{p.name}</span><span className="tabular-nums text-muted">{p.v.length >= 4 ? `${Math.round(mean(p.v))} % aus ${p.v.length} Partien` : 'Noch zu wenig Daten'}</span></div>
                  {p.v.length >= 4 && <Bar label={`Genauigkeit ${p.name}`} value={mean(p.v) / 100} />}
                </li>
              ))}
            </ul>
          )}
        </Panel>

          </>
        )}
        {view === 'taktik' && (
          <>
        <Panel title="Taktikwertung">
          {rating.length < 2 ? <TooFew>Der Verlauf beginnt, sobald du an zwei Tagen Aufgaben gelöst hast. Aktuell: {Math.round(d.rating)}.</TooFew> : <LineChart title="Wertung am Ende des Tages" points={rating.slice(-90).map((r) => ({ label: dayLabel(r.day), y: r.rating }))} format={(y) => String(Math.round(y))} />}
        </Panel>

        <Panel title="Deine größten Schwächen">
          {!weak ? (
            <TooFew>Löse etwa 30 Aufgaben oder lass {MIN_GAMES} Partien analysieren.</TooFew>
          ) : weak.length === 0 ? (
            <p className="text-muted">Im Moment fällt nichts deutlich ab. Mach mit dem Tagesplan weiter.</p>
          ) : (
            <ol className="grid grid-cols-1 gap-3 ">
              {weak.map((w, i) => (
                <li key={w.key} className="flex flex-col gap-2 border-t border-line pt-3 first:border-0 first:pt-0">
                  <p className="font-bold">{i + 1}. {w.title}</p>
                  <p className="flex-1 text-muted">{w.why}</p>
                  <LinkButton to={w.to} >Jetzt trainieren</LinkButton>
                </li>
              ))}
            </ol>
          )}
        </Panel>

        <Panel title="Trefferquote je Motiv">
          {stats.length === 0 ? <TooFew>Ein Motiv erscheint hier nach {MIN_TRIES} Aufgaben.</TooFew> : (
            <ul className="space-y-3">
              {stats.sort((a, b) => a.rate - b.rate).map((x) => (
                <li key={x.key}>
                  <div className="mb-1 flex justify-between"><span className="font-semibold">{THEMES.find((t) => t.key === x.key)!.name}</span><span className="tabular-nums text-muted">{Math.round(x.rate * 100)} % ({x.hits} von {x.tries})</span></div>
                  <Bar label={`Trefferquote ${THEMES.find((t) => t.key === x.key)!.name}`} value={x.rate} />
                </li>
              ))}
            </ul>
          )}
        </Panel>

          </>
        )}
        {view === 'eroeffnungen' && (
          <>
          <Panel title="Ergebnisse nach Eröffnung">
            {openings.length === 0 ? <TooFew>Lade Partien oder spiele gegen den Computer.</TooFew> : (
              <table className="w-full text-left">
                <thead className="text-sm text-muted"><tr><th className="font-normal">Eröffnung</th><th className="px-1 text-right font-normal">Siege</th><th className="px-1 text-right font-normal">Remis</th><th className="pl-1 text-right font-normal">Verl.</th></tr></thead>
                <tbody>{openings.slice(0, 12).map((o) => <tr key={o.name} className="border-t border-line"><td className="py-2">{o.name}</td><td className="px-1 text-right tabular-nums">{o.win}</td><td className="px-1 text-right tabular-nums">{o.draw}</td><td className="pl-1 text-right tabular-nums">{o.loss}</td></tr>)}</tbody>
              </table>
            )}
          </Panel>
          <Panel title="Sichere Eröffnungsstellungen">
            <ul className="space-y-3">
              {reps.map((o) => (
                <li key={o.name}>
                  <div className="mb-1 flex justify-between"><span className="font-semibold">{o.name}</span><span className="tabular-nums text-muted">{o.solid} von {o.total}</span></div>
                  <Bar label={`Sichere Stellungen ${o.name}`} value={o.total ? o.solid / o.total : 0} tone="good" />
                </li>
              ))}
            </ul>
            <p className="mt-3 text-sm text-muted">Sicher heißt: Du wirst die Stellung voraussichtlich noch in einer Woche wissen.</p>
          </Panel>
          </>
        )}
      </div>
    </Page>
  )
}
