import { useLiveQuery } from 'dexie-react-hooks'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { KontoHint } from '../components/KontoStatus'
import { Button, LinkButton, Loading, Page, Panel } from '../components/ui'
import { backupDue, saveBackupFile } from '../lib/backup'
import { db } from '../lib/db'
import { MIN_SECONDS } from '../lib/days'
import { kontoEnabled, useKonto } from '../lib/konto'
import { isComplete, loadSession, makePlan, startSession } from '../lib/session'
import { saveSettings, useSettings } from '../lib/settings'
import { dayKey, streak } from '../lib/time'

export default function Today() {
  const s = useSettings()
  const nav = useNavigate()
  const konto = useKonto()
  const data = useLiveQuery(async () => {
    const now = Date.now()
    const session = await loadSession(now)
    const days = await db.days.toArray()
    return {
      session,
      plan: session?.plan ?? (await makePlan(0, now)),
      seconds: days.find((d) => d.day === dayKey(now))?.seconds ?? 0,
      streak: streak(days.filter((d) => d.planDone || d.seconds >= MIN_SECONDS).map((d) => d.day), now),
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
  return (
    <Page
      title={complete ? 'Für heute geschafft' : 'Heute'}
      lead={new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}
      actions={
        <Link to="/einstellungen" aria-label="Einstellungen" className="inline-flex h-11 w-11 items-center justify-center rounded-xl text-accent hover:bg-accent-soft lg:hidden">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden><path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5" /></svg>
        </Link>
      }
    >
      <div className="max-w-2xl space-y-5">
        <Button variant={complete ? 'secondary' : 'primary'} className="min-h-16 w-full !text-xl" onClick={go}>
          {complete ? 'Noch eine Runde trainieren' : session ? 'Training fortsetzen' : 'Heutiges Training starten'}
        </Button>
        <p className="text-muted">
          {complete ? `${Math.max(1, Math.round(data.seconds / 60))} Minuten geübt. Morgen geht es mit dem weiter, was dann fällig ist.` : `Etwa ${minutes} Minuten.`}
          {data.streak >= 2 && ` ${data.streak} Trainingstage in Folge.`}
        </p>
        {!complete && (
          <Panel title="Das steht an">
            <ol className="space-y-4">
              {plan.blocks.map((b, i) => {
                const done = session?.done.includes(b.id)
                return (
                  <li key={b.id} className="flex gap-3">
                    <span aria-hidden className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-2 text-sm font-bold ${done ? 'border-good text-good' : 'border-line text-muted'}`}>{done ? '✓' : i + 1}</span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold">{b.title}{done && <span className="sr-only"> (erledigt)</span>}<span className="float-right pl-2 text-sm font-normal tabular-nums text-muted">{b.minutes} Min.</span></p>
                      <p className="text-muted">{b.why}</p>
                    </div>
                  </li>
                )
              })}
            </ol>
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
    </Page>
  )
}
