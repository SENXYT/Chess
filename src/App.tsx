import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, Loading, Page } from './components/ui'
import { autoResume } from './lib/analysis'
import { watchGames } from './lib/autoload'
import { coachById } from './lib/coach'
import { db } from './lib/db'
import { startKonto, unsettled, useKonto } from './lib/konto'
import { prefetchPuzzles } from './lib/puzzles'
import { currentRating } from './lib/rating'
import { getSettings, saveSettings, useSettings } from './lib/settings'
import { setSound } from './lib/sound'
import { prepareVoice } from './lib/stimme'

const AnalysisBoard = lazy(() => import('./pages/AnalysisBoard'))
const Tactics = lazy(() => import('./pages/Tactics'))
const TacticsTrain = lazy(() => import('./pages/TacticsTrain'))
const TimedTactics = lazy(() => import('./pages/TimedTactics'))
const Squares = lazy(() => import('./pages/Squares'))
const CheckTraining = lazy(() => import('./pages/CheckTraining'))
const Openings = lazy(() => import('./pages/Openings'))
const OpeningChoice = lazy(() => import('./pages/OpeningChoice'))
const OpeningDetail = lazy(() => import('./pages/OpeningDetail'))
const LineEditor = lazy(() => import('./pages/LineEditor'))
const LearnPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.LearnPage })))
const TheoryPage = lazy(() => import('./components/Theorie').then((m) => ({ default: m.TheoryPage })))
const DrillPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.DrillPage })))
const PunishPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.PunishPage })))
const RealPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.RealPage })))
const Practice = lazy(() => import('./pages/Practice'))
const Mistakes = lazy(() => import('./pages/Mistakes'))
const Play = lazy(() => import('./pages/Computer'))
const Today = lazy(() => import('./pages/Today'))
const Training = lazy(() => import('./pages/Training'))
const Start = lazy(() => import('./pages/Start'))
const Games = lazy(() => import('./pages/Games'))
const GameDetail = lazy(() => import('./pages/GameDetail'))
const Review = lazy(() => import('./pages/Review'))
const MistakeTraining = lazy(() => import('./pages/MistakeTraining'))
const Endgames = lazy(() => import('./pages/Endgames'))
const EndgamePage = lazy(() => import('./pages/Endgames').then((m) => ({ default: m.EndgamePage })))
const Progress = lazy(() => import('./pages/Progress'))
const Account = lazy(() => import('./pages/Account'))
const SettingsPage = lazy(() => import('./pages/Settings'))

/** Auf Übungsseiten stört das Hauptmenü nur. */
const FOCUS = /^\/(start|training|partien\/(computer|fehler|[^/]+\/(durchgehen|theorie))|endspiele\/.+|taktik\/\w+|eroeffnungen\/(abfragen|[^/]+\/(lernen|ernstfall|strafen|bearbeiten)))/

const NAV: { to: string; label: string; icon: ReactNode; /** diese Seiten gehören auch dazu */ under: RegExp }[] = [
  { to: '/', label: 'Heute', under: /^\/$/, icon: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /> },
  { to: '/ueben', label: 'Üben', under: /^\/(ueben|taktik|eroeffnungen|endspiele)/, icon: <path d="M13 3 5 14h6l-1 7 8-11h-6z" /> },
  { to: '/spielen', label: 'Spielen', under: /^\/(spielen|partien|analyse)/, icon: <path d="M4 4h16v16H4zM4 12h16M12 4v16" /> },
  { to: '/ich', label: 'Ich', under: /^\/(ich|einstellungen|konto)/, icon: <path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.8-4 3.700-6 7.500-6s6.700 2 7.500 6" /> },
]

class ErrorBoundary extends Component<{ children: ReactNode; resetKey: string }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  componentDidUpdate(prev: { resetKey: string }) {
    if (prev.resetKey !== this.props.resetKey && this.state.error) this.setState({ error: null })
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <Page title="Hier ist etwas schiefgelaufen" lead="Deine Daten sind gespeichert. Lade die Seite neu, dann geht es meist weiter.">
        <p className="mb-4 break-words text-sm text-muted">{this.state.error.message}</p>
        <Button variant="primary" onClick={() => location.reload()}>Neu laden</Button>
      </Page>
    )
  }
}

/** So lange liegt mindestens zwischen zwei Nachfragen nach einer neuen Version */
const UPDATE_GAP = 20_000
function UpdateHint() {
  const [worker, setWorker] = useState<ServiceWorkerRegistration>()
  const { needRefresh: [need, setNeed], updateServiceWorker } = useRegisterSW({ onRegisteredSW: (_, r) => setWorker(r) })
  // Von allein sucht der Browser nur beim Neustart. Auf dem iPad bleibt die App aber tagelang offen.
  useEffect(() => {
    if (!worker) return
    let last = Date.now()
    const look = () => {
      if (document.visibilityState !== 'visible' || navigator.onLine === false || Date.now() - last < UPDATE_GAP) return
      last = Date.now()
      void worker.update().catch(() => {})
    }
    const every = setInterval(look, 5 * 60_000)
    window.addEventListener('focus', look)
    window.addEventListener('online', look)
    document.addEventListener('visibilitychange', look)
    return () => {
      clearInterval(every)
      window.removeEventListener('focus', look)
      window.removeEventListener('online', look)
      document.removeEventListener('visibilitychange', look)
    }
  }, [worker])
  if (!need) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-line bg-surface p-3 pl-5 shadow-lg lg:bottom-6">
      <span className="flex-1">Eine neue Version ist da.</span>
      <Button variant="ghost" onClick={() => setNeed(false)}>Später</Button>
      <Button variant="primary" onClick={() => void updateServiceWorker(true)}>Laden</Button>
    </div>
  )
}

function useApplySettings() {
  const s = useSettings()
  useEffect(() => {
    void getSettings().then((x) => {
      if (!x.installedAt) void saveSettings({ installedAt: Date.now() })
    })
    void navigator.storage?.persist?.()
    void autoResume()
  }, [])
  useEffect(() => {
    try { return startKonto() } catch { /* Browser sperrt alle Website-Daten: Das sagt `Blocked` */ }
  }, [])
  // Neue Partien von Lichess und Chess.com: beim Öffnen und bei jeder Rückkehr zur App
  const wait = unsettled(useKonto())
  useEffect(() => {
    if (!s?.onboarded || wait || !(s.lichessUser || s.chesscomUser)) return
    return watchGames()
  }, [s?.onboarded, s?.lichessUser, s?.chesscomUser, wait])
  // Aufgaben passend zur Stärke für den Flugmodus vorhalten, sobald die App in Ruhe läuft
  useEffect(() => {
    if (!s?.onboarded) return
    const t = setTimeout(() => void currentRating(s.startRating).then((r) => prefetchPuzzles(r.rating)).catch(() => {}), 4000)
    return () => clearTimeout(t)
  }, [s?.onboarded])
  // Auch die Stimme des Coaches (rund 3 MB), damit er im Flugmodus sprechen kann
  const coach = s?.onboarded && s.coachId !== 'aus' ? coachById(s.coachId || 'merlin').id : null
  useEffect(() => {
    if (!coach || s?.voice === 'aus') return
    const t = setTimeout(() => void prepareVoice(coach).catch(() => {}), 5000)
    return () => clearTimeout(t)
  }, [coach, s?.voice])
  useEffect(() => {
    if (!s) return
    setSound(s.sound)
    const root = document.documentElement
    root.dataset.board = s.board
    root.dataset.pieces = s.pieces
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      root.dataset.theme = s.theme === 'auto' ? (mq.matches ? 'dark' : 'light') : s.theme
    }
    apply()
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [s])
  return s
}

/** Ohne Datenbank kann die App nichts zeigen. Dann lieber ein klarer Satz als ein endloses „Einen Moment …“. */
function useBlocked() {
  const [blocked, setBlocked] = useState(false)
  useEffect(() => { db.open().catch(() => setBlocked(true)) }, [])
  return blocked
}

/** Schlägt das Speichern fehl, weil der Platz voll ist, muss man es erfahren. */
function StorageHint() {
  const [full, setFull] = useState(false)
  useEffect(() => {
    const look = (e: PromiseRejectionEvent) => {
      const r = e.reason as { name?: string; inner?: { name?: string } } | undefined
      if ([r?.name, r?.inner?.name].includes('QuotaExceededError')) setFull(true)
    }
    window.addEventListener('unhandledrejection', look)
    return () => window.removeEventListener('unhandledrejection', look)
  }, [])
  if (!full) return null
  return (
    <div role="alert" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-md items-center gap-2 rounded-xl border border-line bg-surface p-3 pl-5 shadow-lg lg:bottom-6">
      <span className="flex-1"><b>Der Speicher ist voll.</b> Neues wird gerade nicht gespeichert. Mach auf dem Gerät etwas Platz.</span>
      <Button onClick={() => setFull(false)}>Verstanden</Button>
    </div>
  )
}

export default function App() {
  const s = useApplySettings()
  const blocked = useBlocked()
  const loc = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0) // gibt in neuen Browsern ein Promise zurück – nicht an React weiterreichen
  }, [loc.pathname])
  if (blocked) return <Page title="Dein Browser speichert nichts" lead="Die App legt alles auf deinem Gerät ab. Erlaube Website-Daten in den Einstellungen des Browsers oder nimm ein normales statt eines privaten Fensters. Lade die Seite danach neu."><Button variant="primary" onClick={() => location.reload()}>Neu laden</Button></Page>
  if (!s) return <Loading />
  const focus = FOCUS.test(loc.pathname)
  return (
    <div className="min-h-dvh overflow-x-clip bg-bg">
      {!focus && <Nav path={loc.pathname} />}
      <main className={focus ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[calc(4.75rem+env(safe-area-inset-bottom))] lg:pb-0'}>
        <ErrorBoundary resetKey={loc.pathname}>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/start" element={<Start />} />
              <Route path="/training" element={<Training />} />
              <Route path="/partien" element={<Games />} />
              <Route path="/partien/computer" element={<Play key={loc.search} />} />
              <Route path="/spielen" element={<Play />} />
              <Route path="/ueben" element={<Practice />} />
              <Route path="/ueben/fehler" element={<Mistakes />} />
              <Route path="/partien/fehler" element={<MistakeTraining />} />
              <Route path="/partien/:id/durchgehen" element={<Review />} />
              <Route path="/partien/:id/theorie" element={<TheoryPage />} />
              <Route path="/partien/:id" element={<GameDetail />} />
              <Route path="/endspiele" element={<Endgames />} />
              <Route path="/endspiele/:id/:n" element={<EndgamePage />} />
              <Route path="/ich" element={<Progress />} />
              <Route path="/fortschritt" element={<Navigate to="/ich" replace />} />
              <Route path="/taktik" element={<Tactics />} />
              <Route path="/taktik/ueben" element={<TacticsTrain />} />
              <Route path="/taktik/zeit" element={<TimedTactics />} />
              <Route path="/taktik/felder" element={<Squares />} />
              <Route path="/taktik/patzer" element={<CheckTraining key="c" kind="check" />} />
              <Route path="/taktik/haengend" element={<CheckTraining key="h" kind="hanging" />} />
              <Route path="/eroeffnungen" element={<Openings />} />
              <Route path="/eroeffnungen/abfragen" element={<DrillPage />} />
              <Route path="/eroeffnungen/auswahl" element={<OpeningChoice />} />
              <Route path="/eroeffnungen/:id" element={<OpeningDetail />} />
              <Route path="/eroeffnungen/:id/lernen/:line" element={<LearnPage />} />
              <Route path="/eroeffnungen/:id/strafen" element={<PunishPage />} />
              <Route path="/eroeffnungen/:id/ernstfall" element={<RealPage />} />
              <Route path="/eroeffnungen/:id/bearbeiten/:line" element={<LineEditor />} />
              <Route path="/analyse" element={<AnalysisBoard />} />
              <Route path="/konto" element={<Account />} />
              <Route path="/einstellungen" element={<SettingsPage />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </main>
      <UpdateHint />
      <StorageHint />
    </div>
  )
}

/** Am Handy unten, am PC oben. Auf „Heute“ steht links das große Brett, das Menü beginnt dann daneben. */
function Nav({ path }: { path: string }) {
  const home = path === '/'
  return (
    <nav aria-label="Hauptmenü" className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] lg:static lg:border-0">
      {/* Auf „Heute“ liegt das Menü über der Seite, aber an derselben Stelle wie überall. */}
      <div className={`lg:mx-auto lg:flex lg:max-w-6xl lg:items-center lg:justify-between lg:px-16 lg:pt-5 ${home ? 'lg:absolute lg:inset-x-0' : ''}`}>
        <Link to="/" className={`hidden text-lg font-semibold ${home ? '' : 'lg:block'}`}>Schach-Trainer</Link>
        <ul className="mx-auto flex max-w-lg lg:mr-0 lg:gap-8">
          {NAV.map((n) => {
            const on = n.under.test(path)
            return (
              // Unsichtbar in Fett darunter: So ist jeder Punkt immer gleich breit und schiebt die anderen nicht.
              <li key={n.to} className="min-w-0 flex-1 lg:flex-none">
                <Link to={n.to} data-label={n.label} aria-current={on ? 'page' : undefined} className={`flex h-[4.5rem] flex-col items-center justify-center gap-1 text-[0.8125rem] lg:h-11 lg:gap-0 lg:text-base lg:after:invisible lg:after:h-0 lg:after:overflow-hidden lg:after:font-bold lg:after:content-[attr(data-label)] ${on ? 'font-bold text-accent' : 'font-medium text-muted hover:text-ink'}`}>
                  <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={on ? 2.4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="lg:hidden">{n.icon}</svg>
                  {n.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </nav>
  )
}
