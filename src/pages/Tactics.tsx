import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Bar, LinkButton, Loading, Page, Panel } from '../components/ui'
import { LADDER, THEMES } from '../data/themes'
import { db } from '../lib/db'
import { ladderStage, themeStats } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import { useSettings } from '../lib/settings'
import { dueCards } from '../lib/srs'
import { enoughData, findWeaknesses } from '../lib/weakness'

export default function Tactics() {
  const settings = useSettings()
  const data = useLiveQuery(async () => {
    const attempts = await db.attempts.toArray()
    const games = await db.games.toArray()
    const r = await currentRating(settings?.startRating)
    return { attempts, games, rating: r.rating, due: (await dueCards(['puzzle'])).length }
  }, [settings?.startRating])
  if (!data) return <Loading />
  const stats = themeStats(data.attempts)
  const stage = ladderStage(stats)
  const weak = enoughData(data.attempts, data.games) ? findWeaknesses(data.attempts, data.games, data.rating).filter((w) => w.kind === 'motif') : []

  return (
    <Page title="Taktik" lead={<>Deine Taktikwertung: <b className="text-ink tabular-nums">{Math.round(data.rating)}</b></>}>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          {data.due > 0 && (
            <Panel title={`${data.due} ${data.due === 1 ? 'Aufgabe' : 'Aufgaben'} zu wiederholen`}>
              <p className="mb-3 text-muted">Diese hast du früher nicht gelöst. Heute sind sie wieder dran.</p>
              <LinkButton to="/taktik/ueben?modus=wiederholen" variant="primary" className="w-full">Jetzt wiederholen</LinkButton>
            </Panel>
          )}
          <Panel title="Aufgaben">
            <div className="grid grid-cols-1 gap-2">
              <LinkButton to="/taktik/ueben" variant={data.due ? 'secondary' : 'primary'}>Gemischt, passend zu deiner Stärke</LinkButton>
              {weak.length > 0 ? (
                <LinkButton to="/taktik/ueben?modus=schwaechen">Schwächentraining: {weak.slice(0, 2).map((w) => w.title).join(' und ')}</LinkButton>
              ) : (
                <p className="px-1 py-2 text-muted">Schwächentraining: Noch zu wenig Daten. Löse zuerst etwa 30 Aufgaben.</p>
              )}
              <div className="grid grid-cols-2 gap-2">
                <LinkButton to="/taktik/zeit?min=3">3 Minuten</LinkButton>
                <LinkButton to="/taktik/zeit?min=5">5 Minuten</LinkButton>
              </div>
            </div>
          </Panel>
          <Panel title="Patzer-Check">
            <p className="mb-3 text-muted">Drei Fragen vor jedem Zug. Das ist die wichtigste Gewohnheit, um keine Figuren mehr einzustellen.</p>
            <div className="grid grid-cols-1 gap-2">
              <LinkButton to="/taktik/patzer">Die drei Fragen üben</LinkButton>
              <LinkButton to="/taktik/haengend">Nur hängende Figuren finden</LinkButton>
            </div>
          </Panel>
          <Panel title="Felder finden">
            <p className="mb-3 text-muted">Wo ist e5? Eine Minute, und du findest dich auf dem Brett schneller zurecht.</p>
            <LinkButton to="/taktik/felder" className="w-full">Felder üben</LinkButton>
          </Panel>
        </div>
        <div className="space-y-4">
          <Panel title="Deine Lernreihenfolge" aside={stage < LADDER.length ? `Stufe ${stage + 1} von ${LADDER.length}` : 'Geschafft'}>
            <ol className="space-y-1">
              {LADDER.map((t, i) => {
                const s = stats.get(t.key)!
                const done = i < stage
                return (
                  <li key={t.key}>
                    <Link to={`/taktik/ueben?motiv=${t.key}`} className={`flex min-h-12 items-center gap-3 rounded-xl px-2 py-1 hover:bg-accent-soft ${i === stage ? 'bg-accent-soft' : ''}`}>
                      <span aria-hidden className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${done ? 'border-good text-good' : i === stage ? 'border-accent text-accent' : 'border-line text-muted'}`}>{done ? '✓' : i + 1}</span>
                      <span className="min-w-0 flex-1">
                        <span className="font-semibold">{t.name}</span>
                        <Bar label={`${t.name}: Trefferquote`} value={s.rate} tone={s.rate >= 0.75 ? 'good' : 'accent'} />
                      </span>
                      <span className="w-20 text-right text-sm tabular-nums text-muted">{s.tries ? `${s.hits} von ${s.tries}` : 'neu'}</span>
                    </Link>
                  </li>
                )
              })}
            </ol>
            <p className="mt-3 text-sm text-muted">Ein Motiv sitzt, wenn du mindestens 15 Aufgaben versucht und drei Viertel davon ohne Hilfe gelöst hast.</p>
          </Panel>
          <details className="rounded-2xl border border-line bg-surface p-4">
            <summary className="cursor-pointer text-lg font-bold">Weitere Motive</summary>
            <ul className="mt-3 grid grid-cols-2 gap-2">
              {THEMES.slice(LADDER.length).map((t) => (
                <li key={t.key}><LinkButton to={`/taktik/ueben?motiv=${t.key}`} className="h-full w-full !px-2 text-sm">{t.name}</LinkButton></li>
              ))}
            </ul>
          </details>
        </div>
      </div>
    </Page>
  )
}
