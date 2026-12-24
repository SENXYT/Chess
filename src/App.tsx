import { Component, lazy, Suspense, useEffect, type ReactNode } from 'react'
import { NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { Button, Loading, Page } from './components/ui'
import { autoResume } from './lib/analysis'
import { coachById } from './lib/coach'
import { startKonto } from './lib/konto'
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
const DrillPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.DrillPage })))
const RealPage = lazy(() => import('./pages/OpeningTraining').then((m) => ({ default: m.RealPage })))
const Today = lazy(() => import('./pages/Today'))
const Training = lazy(() => import('./pages/Training'))
const Start = lazy(() => import('./pages/Start'))
const Games = lazy(() => import('./pages/Games'))
const GameDetail = lazy(() => import('./pages/GameDetail'))
const Review = lazy(() => import('./pages/Review'))
const MistakeTraining = lazy(() => import('./pages/MistakeTraining'))
const Computer = lazy(() => import('./pages/Computer'))
const Endgames = lazy(() => import('./pages/Endgames'))
const EndgamePage = lazy(() => import('./pages/Endgames').then((m) => ({ default: m.EndgamePage })))
const Progress = lazy(() => import('./pages/Progress'))
const Account = lazy(() => import('./pages/Account'))
const SettingsPage = lazy(() => import('./pages/Settings'))

/** Auf Übungsseiten stört das Hauptmenü nur. */
const FOCUS = /^\/(start|training|partien\/(computer|fehler|[^/]+\/durchgehen)|endspiele\/.+|taktik\/\w+|eroeffnungen\/(abfragen|[^/]+\/(lernen|ernstfall|bearbeiten)))/

const NAV: { to: string; label: string; icon: ReactNode; desktop?: boolean }[] = [
  { to: '/', label: 'Heute', icon: <path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z" /> },
  { to: '/eroeffnungen', label: 'Eröffnungen', icon: <path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v13c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v13" /> },
  { to: '/taktik', label: 'Taktik', icon: <path d="M13 3 5 14h6l-1 7 8-11h-6z" /> },
  { to: '/partien', label: 'Partien', icon: <path d="M4 4h16v16H4zM4 12h16M12 4v16" /> },
  { to: '/fortschritt', label: 'Fortschritt', icon: <path d="M4 20h16M4 16l5-5 4 3 7-8" /> },
  { to: '/einstellungen', label: 'Einstellungen', desktop: true, icon: <path d="M4 7h10M18 7h2M4 17h2M10 17h10M16 4.500v5M8 14.500v5" /> },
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

function UpdateHint() {
  const { needRefresh: [need, setNeed], updateServiceWorker } = useRegisterSW()
  if (!need) return null
  return (
    <div role="status" className="fixed inset-x-3 bottom-24 z-40 mx-auto flex max-w-md items-center gap-2 rounded-lg border-2 border-line bg-surface p-3 shadow-lg lg:bottom-6">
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
  useEffect(startKonto, [])
  // Aufgaben passend zur Stärke für den Flugmodus vorhalten, sobald die App in Ruhe läuft
  useEffect(() => {
    if (!s?.onboarded) return
    const t = setTimeout(() => void currentRating(s.startRating).then((r) => prefetchPuzzles(r.rating)).catch(() => {}), 4000)
    return () => clearTimeout(t)
  }, [s?.onboarded])
  // Auch die Stimme des Coaches (rund 3 MB), damit er im Flugmodus sprechen kann
  const coach = s?.onboarded && s.coachId !== 'aus' ? coachById(s.coachId || 'merlin').id : null
  useEffect(() => {
    if (!coach) return
    const t = setTimeout(() => void prepareVoice(coach).catch(() => {}), 5000)
    return () => clearTimeout(t)
  }, [coach])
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

export default function App() {
  const s = useApplySettings()
  const loc = useLocation()
  useEffect(() => {
    window.scrollTo(0, 0) // gibt in neuen Browsern ein Promise zurück – nicht an React weiterreichen
  }, [loc.pathname])
  if (!s) return <Loading />
  const focus = FOCUS.test(loc.pathname)
  return (
    <div className={`min-h-dvh bg-bg ${focus ? '' : 'lg:pl-52'}`}>
      <main className={focus ? 'pb-[env(safe-area-inset-bottom)]' : 'pb-[calc(4.5rem+env(safe-area-inset-bottom))] lg:pb-0'}>
        <ErrorBoundary resetKey={loc.pathname}>
          <Suspense fallback={<Loading />}>
            <Routes>
              <Route path="/" element={<Today />} />
              <Route path="/start" element={<Start />} />
              <Route path="/training" element={<Training />} />
              <Route path="/partien" element={<Games />} />
              <Route path="/partien/computer" element={<Computer key={loc.search} />} />
              <Route path="/partien/fehler" element={<MistakeTraining />} />
              <Route path="/partien/:id/durchgehen" element={<Review />} />
              <Route path="/partien/:id" element={<GameDetail />} />
              <Route path="/endspiele" element={<Endgames />} />
              <Route path="/endspiele/:id/:n" element={<EndgamePage />} />
              <Route path="/fortschritt" element={<Progress />} />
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
      {!focus && <Nav />}
      <UpdateHint />
    </div>
  )
}

function Nav() {
  return (
    <nav
      aria-label="Hauptmenü"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:inset-y-0 lg:right-auto lg:w-52 lg:border-r lg:border-t-0 lg:p-3"
    >
      <p className="display hidden px-3 pb-6 pt-3 text-2xl font-extrabold leading-none lg:block">Schach-<br />Trainer</p>
      <ul className="mx-auto flex max-w-lg lg:flex-col lg:gap-1">
        {NAV.map((n) => (
          <li key={n.to} className={`min-w-0 flex-1 ${n.desktop ? 'hidden lg:block' : ''}`}>
            <NavLink
              to={n.to}
              end={n.to === '/'}
              className={({ isActive }) =>
                `flex min-h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-lg lg:px-3 lg:text-base ${isActive ? 'text-ink lg:bg-marker lg:text-marker-ink [&_.nav-icon]:bg-marker [&_.nav-icon]:text-marker-ink' : 'text-muted hover:text-ink'}`
              }
            >
              <span className="nav-icon rounded-md px-3 py-1 lg:p-0">
                <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  {n.icon}
                </svg>
              </span>
              {n.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
