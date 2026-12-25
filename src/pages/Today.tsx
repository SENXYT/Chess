import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { KontoHint } from '../components/KontoStatus'
import { CoachFace, CoachPicker, SpeakButton, useAutoSpeak, useCoach } from '../components/Coach'
import { Button, LinkButton, Loading, Panel } from '../components/ui'
import { backupDue, saveBackupFile } from '../lib/backup'
import { coachById, outcomeText, resultOf, say, type CoachId } from '../lib/coach'
import { db } from '../lib/db'
import { MIN_SECONDS } from '../lib/days'
import { kontoEnabled, useKonto } from '../lib/konto'
import { isComplete, loadSession, makePlan, startSession } from '../lib/session'
import { saveSettings, useSettings } from '../lib/settings'
import { dayKey, dayStart, streak } from '../lib/time'

function Greeting({ id, text, quiet }: { id: CoachId; text: string; /** noch kein Coach gewählt */ quiet: boolean }) {
  useAutoSpeak(quiet ? null : id, () => text, true)
  return (
    <div className="flex max-w-xl items-start gap-2">
      <p className="display min-w-0 flex-1 text-2xl font-extrabold leading-tight lg:text-4xl">{text}</p>
      <SpeakButton id={id} text={() => text} className="text-white hover:bg-white/15" />
    </div>
  )
}

export default function Today() {
  const s = useSettings()
  const nav = useNavigate()
  const konto = useKonto()
  const coach = useCoach()
  const data = useLiveQuery(async () => {
    const now = Date.now()
    const session = await loadSession(now)
    const days = await db.days.toArray()
    return {
      session,
      plan: session?.plan ?? (await makePlan(0, now)),
      seconds: days.find((d) => d.day === dayKey(now))?.seconds ?? 0,
      streak: streak(days.filter((d) => d.planDone || d.seconds >= MIN_SECONDS).map((d) => d.day), now),
      game: (await db.games.orderBy('at').reverse().limit(5).toArray()).find((g) => g.state === 'done' && !g.reviewedAt && now - g.addedAt < 14 * 86_400_000),
      started: (await db.attempts.count()) + (await db.cards.count()) > 0,
    }
  }, [s?.minutes, s?.style])
  if (!s) return <Loading />
  if (!s.onboarded) return <Navigate to="/start" replace />
  if (!data) return <Loading />
  const { session, plan } = data
  const complete = !!session && isComplete(session)
  const minutes = plan.blocks.filter((b) => !session?.done.includes(b.id)).reduce((n, b) => n + b.minutes, 0)
  const go = () => void startSession().then(() => nav('/training'))
  const line = complete ? 'geschafft' : session?.done.length ? 'weiter' : 'hallo'
  const current = complete ? -1 : plan.blocks.findIndex((b) => !session?.done.includes(b.id))
  return (
    <>
      <div className="bg-hero text-white">
        <div className="mx-auto max-w-5xl px-4 pt-4 lg:pt-8">
          <div className="flex items-start justify-between gap-2">
            <h1 className="text-xl font-bold leading-tight">{complete ? 'Für heute geschafft' : 'Heute'}<span className="block font-sans text-base font-normal tracking-normal opacity-85">{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</span></h1>
            <Link to="/einstellungen" aria-label="Einstellungen" className="-mr-2 inline-flex h-11 w-11 items-center justify-center rounded-lg text-white hover:bg-white/15 lg:hidden">
              <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5" /></svg>
            </Link>
          </div>
          <div className="flex items-end gap-4 pt-4 lg:gap-8">
            <div className="min-w-0 flex-1 pb-6 lg:pb-10">
              {coach && <Greeting id={coach} text={say(coach, line, plan.round + Math.round(dayStart(Date.now()) / 86_400_000))} quiet={s.coachId === ''} />}
              <Button variant="primary" className="mt-5 min-h-14 w-full max-w-md !text-xl" onClick={go}>
                {complete ? 'Noch eine Runde trainieren' : session ? 'Training fortsetzen' : 'Heutiges Training starten'}
              </Button>
              <p className="mt-3 opacity-90">
                {complete ? `${Math.max(1, Math.round(data.seconds / 60))} Minuten geübt.` : `Etwa ${minutes} Minuten.`}
                {data.streak >= 2 && ` ${data.streak} Trainingstage in Folge.`}
              </p>
            </div>
            {coach && <CoachFace id={coach} mood={complete ? 'froh' : 'normal'} className="-mb-1.5 h-28 w-28 sm:h-40 sm:w-40 lg:h-56 lg:w-56" />}
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 pb-10 pt-6">
        <div className="max-w-2xl space-y-5">
          {s.coachId === '' && (
            <Panel title="Wer soll dich trainieren?">
              <p className="mb-3 text-muted">Dein Coach spricht mit dir bei Übungen und Partien. Du kannst jederzeit in den Einstellungen wechseln.</p>
              <CoachPicker />
            </Panel>
          )}
          {!complete && (
            <section aria-label="Das steht an">
              <h2 className="mb-3 text-xl font-bold">Dein Weg über das Brett</h2>
              <ol className="overflow-hidden rounded-lg bg-surface">
                {plan.blocks.map((b, i) => {
                  const done = session?.done.includes(b.id)
                  const now = i === current
                  return (
                    <li key={b.id} className="flex">
                      <span aria-hidden className={`flex w-16 shrink-0 items-center justify-center text-xl font-extrabold text-marker-ink ${i % 2 ? 'bg-bd' : 'bg-bl'}`}>
                        {now ? <span className="cg-wrap piece-inline !h-12 !w-12"><piece className="pawn white" /></span> : done ? '✓' : i + 1}
                      </span>
                      <div className={`flex min-h-16 min-w-0 flex-1 flex-col justify-center px-4 py-3 ${now ? 'bg-accent-soft' : ''}`}>
                        <p className="flex items-baseline justify-between gap-3"><span className={now ? 'text-lg font-bold' : done ? 'text-muted' : 'font-semibold'}>{b.title}{done && <span className="sr-only"> (erledigt)</span>}</span><span className="shrink-0 text-sm tabular-nums text-muted">{b.minutes} Min.</span></p>
                        {now && <p className="mt-0.5 text-muted">{b.why}</p>}
                      </div>
                    </li>
                  )
                })}
                <li className="flex">
                  <span aria-hidden className={`flex h-16 w-16 shrink-0 items-center justify-center ${plan.blocks.length % 2 ? 'bg-bd' : 'bg-bl'}`}><span className="cg-wrap piece-inline !h-12 !w-12"><piece className="queen white" /></span></span>
                  <p className="flex items-center px-4 text-muted">Drüben angekommen, wird dein Bauer zur Dame.</p>
                </li>
              </ol>
            </section>
          )}
          {!s.openingsChosen && plan.blocks.some((b) => b.kind === 'opening-new') && (
            <Panel title="Kannst du schon Eröffnungen?">
              <p className="mb-3 text-muted">Sag kurz, welche. Dann kommt nur dran, was du noch lernen willst.</p>
              <LinkButton to="/eroeffnungen/auswahl">Eröffnungen auswählen</LinkButton>
            </Panel>
          )}
          {data.game && (
            <Panel title="Deine letzte Partie">
              <p className="mb-3 text-muted">{data.game.white} – {data.game.black}, {outcomeText(resultOf(data.game), data.game.myColor)}</p>
              <LinkButton to={`/partien/${encodeURIComponent(data.game.id)}/durchgehen`}>{coach ? `Mit ${coachById(coach).name} durchgehen` : 'Partie durchgehen'}</LinkButton>
            </Panel>
          )}
          <KontoHint />
          <AnalysisStatus />
        {data.started && konto.status !== 'angemeldet' && konto.status !== 'laden' && backupDue(s, Date.now()) && (
          <Panel title="Sicherung speichern?">
            <p className="mb-3 text-muted">Dein Fortschritt liegt nur auf diesem Gerät. {kontoEnabled ? 'Ein Konto oder eine Sicherungsdatei' : 'Eine Sicherungsdatei'} schützt ihn, falls der Browser seine Daten löscht.</p>
            <div className="flex flex-wrap gap-2">
              {kontoEnabled && <LinkButton to="/konto" variant="primary">Konto anlegen</LinkButton>}
              <Button onClick={() => void saveBackupFile()}>Jetzt sichern</Button>
              <Button variant="ghost" onClick={() => void saveSettings({ backupSnooze: Date.now() })}>In einer Woche erinnern</Button>
            </div>
          </Panel>
        )}
        </div>
      </div>
    </>
  )
}
