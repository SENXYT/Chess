import { useLiveQuery } from 'dexie-react-hooks'
import type { ReactNode } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { CoachPicker, CoachSays, useCoach } from '../components/Coach'
import { Crop, TallCrop } from '../components/Crop'
import { KontoHint } from '../components/KontoStatus'
import { Button, LinkButton, Loading } from '../components/ui'
import { useDay } from '../components/useDay'
import { backupDue, saveBackupFile } from '../lib/backup'
import { coachById, outcomeText, resultOf } from '../lib/coach'
import { db } from '../lib/db'
import { MIN_SECONDS } from '../lib/days'
import { kontoEnabled, useKonto } from '../lib/konto'
import { blockPicture } from '../lib/picture'
import { isComplete, isSkipped, loadSession, makePlan, startSession } from '../lib/session'
import { saveSettings, useSettings } from '../lib/settings'
import { dayKey, dayStart, streak } from '../lib/time'

/** Kleiner Hinweis unter dem Tagesplan */
function Hint({ title, text, children }: { title: string; text: ReactNode; children: ReactNode }) {
  return (
    <section className="border-t border-line py-5">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mt-0.5 text-muted">{text}</p>
      <div className="mt-3 flex flex-wrap gap-2">{children}</div>
    </section>
  )
}

export default function Today() {
  const s = useSettings()
  const nav = useNavigate()
  const konto = useKonto()
  const coach = useCoach()
  const day = useDay()
  const data = useLiveQuery(async () => {
    const now = Date.now()
    const session = await loadSession(now)
    const plan = session?.plan ?? (await makePlan(0, now))
    const days = await db.days.toArray()
    const next = plan.blocks.find((b) => !session?.done.includes(b.id)) ?? plan.blocks.at(-1)
    return {
      session,
      plan,
      picture: next ? await blockPicture(next, now) : null,
      seconds: days.find((d) => d.day === dayKey(now))?.seconds ?? 0,
      streak: streak(days.filter((d) => d.planDone || d.seconds >= MIN_SECONDS).map((d) => d.day), now),
      game: (await db.games.orderBy('at').reverse().limit(5).toArray()).find((g) => g.state !== 'pending' && !g.reviewedAt && now - g.addedAt < 14 * 86_400_000),
      started: (await db.attempts.count()) + (await db.cards.count()) > 0,
    }
  }, [s?.minutes, s?.style, day])
  if (!s) return <Loading />
  if (!s.onboarded) return <Navigate to="/start" replace />
  if (!data) return <Loading />
  const { session, plan, picture } = data
  const complete = !!session && isComplete(session)
  const trained = Math.round(data.seconds / 60)
  const minutes = plan.blocks.filter((b) => !session?.done.includes(b.id)).reduce((n, b) => n + b.minutes, 0)
  const go = () => void startSession().then(() => nav('/training'))
  /** Nicht alles nur ausgelassen */
  const practised = plan.blocks.some((b) => session?.done.includes(b.id) && !isSkipped(session, b.id))
  const line = complete && practised ? 'geschafft' : session?.done.length ? 'weiter' : 'hallo'
  const current = complete ? -1 : plan.blocks.findIndex((b) => !session?.done.includes(b.id))
  const long = plan.blocks.length > 4
  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[min(100dvh,58vw)_minmax(0,1fr)]">
      {picture && (
        <>
          <div className="lg:hidden"><Crop picture={picture} cols={5} rows={long ? 3 : 4} /></div>
          <div className="sticky top-0 hidden h-dvh overflow-hidden lg:block"><TallCrop picture={picture} /></div>
        </>
      )}
      <div className="mx-auto w-full max-w-md px-6 pb-8 pt-5 lg:mx-0 lg:max-w-none lg:px-12 lg:pt-32">
        <div className="lg:max-w-md">
          <p className="hidden text-muted lg:block">{new Date().toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
          <header className="flex items-baseline justify-between gap-3">
            <h1 className="text-[2rem] font-bold leading-tight lg:text-[3.25rem]">{!complete ? 'Heute' : practised ? 'Für heute geschafft' : 'Heute ausgelassen'}</h1>
            {!complete && <p className="shrink-0 text-muted">{minutes} {minutes === 1 ? 'Minute' : 'Minuten'}</p>}
          </header>
          {complete ? (
            <p className="mt-2 text-lg text-muted">{trained >= 1 && `${trained} ${trained === 1 ? 'Minute' : 'Minuten'} geübt.`}{data.streak >= 2 && ` ${data.streak} Trainingstage in Folge.`}</p>
          ) : (
            <ol aria-label="Das steht an" className="mt-2 lg:mt-6 lg:text-lg">
              {plan.blocks.map((b, i) => {
                const done = session?.done.includes(b.id), skipped = !!session && isSkipped(session, b.id)
                const now = i === current
                return (
                  <li key={b.id} className={`flex items-baseline gap-3 py-2 ${now ? 'font-semibold' : 'text-muted'}`}>
                    <span aria-hidden className="flex w-3 shrink-0 self-stretch pt-[0.45em]">
                      {skipped ? <span className="font-bold leading-[0.6]">–</span> : done ? <svg viewBox="0 0 12 12" width="12" height="12" fill="none" stroke="var(--good)" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M1.500 6.500l3 3 6-7" /></svg> : <span className={`h-2.5 w-2.5 rounded-full ${now ? 'bg-accent' : 'border-2 border-current opacity-60'}`} />}
                    </span>
                    <span className="min-w-0 flex-1 leading-snug">{b.title}{done && <span className="sr-only"> {skipped ? '(ausgelassen)' : '(erledigt)'}</span>}</span>
                    <span className="shrink-0 tabular-nums">{b.minutes} Min.</span>
                  </li>
                )
              })}
            </ol>
          )}
          <Button variant="primary" className="mt-5 min-h-14 w-full !text-lg lg:mt-8" onClick={go}>
            {complete ? (practised ? 'Noch eine Runde trainieren' : 'Doch noch trainieren') : session ? 'Training fortsetzen' : 'Training starten'}
          </Button>
          {coach && s.coachId !== '' && <div className="mt-6"><CoachSays once line={line} seed={plan.round + Math.round(dayStart(Date.now()) / 86_400_000)} mood={complete && practised ? 'froh' : 'normal'} /></div>}
          <div className="mt-6 space-y-0">
            {s.coachId === '' && (
              <section className="border-t border-line py-5">
                <h2 className="text-lg font-semibold">Wer soll dich trainieren?</h2>
                <p className="mb-4 mt-0.5 text-muted">Dein Coach spricht mit dir bei Übungen und Partien. Zum Wechseln tippst du ihn einfach an.</p>
                <CoachPicker />
              </section>
            )}
            {!s.openingsChosen && plan.blocks.some((b) => b.kind === 'opening-new') && (
              <Hint title="Kannst du schon Eröffnungen?" text="Sag kurz, welche. Dann kommt nur dran, was du noch lernen willst.">
                <LinkButton to="/eroeffnungen/auswahl">Eröffnungen auswählen</LinkButton>
              </Hint>
            )}
            {data.game && (
              <Hint title="Deine letzte Partie" text={<>{data.game.white} – {data.game.black}, {outcomeText(resultOf(data.game), data.game.myColor)}</>}>
                <LinkButton to={`/partien/${encodeURIComponent(data.game.id)}`}>{coach ? `Mit ${coachById(coach).name} auswerten` : 'Partie auswerten'}</LinkButton>
              </Hint>
            )}
            <KontoHint />
            <AnalysisStatus />
            {data.started && konto.status !== 'angemeldet' && konto.status !== 'laden' && backupDue(s, Date.now()) && (
              <Hint title="Sicherung speichern?" text={`Dein Fortschritt liegt nur auf diesem Gerät. ${kontoEnabled ? 'Ein Konto oder eine Sicherungsdatei' : 'Eine Sicherungsdatei'} schützt ihn, falls der Browser seine Daten löscht.`}>
                {kontoEnabled && <LinkButton to="/konto">Konto anlegen</LinkButton>}
                <Button onClick={() => void saveBackupFile()}>Jetzt sichern</Button>
                <Button variant="ghost" onClick={() => void saveSettings({ backupSnooze: Date.now() })}>In einer Woche erinnern</Button>
              </Hint>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
