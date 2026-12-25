import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { CoachSays } from '../components/Coach'
import { ComputerGame } from '../components/ComputerGame'
import { EndgamePlay } from '../components/EndgamePlay'
import { LearnLine } from '../components/LearnLine'
import { MistakeRun } from '../components/MistakeRun'
import { OpeningDrill } from '../components/OpeningDrill'
import { PuzzleRun, type RunSummary } from '../components/PuzzleRun'
import { Bar, Button, Loading } from '../components/ui'
import { useKeys } from '../components/useKeys'
import { START_FEN } from '../lib/chess'
import { db, type Puzzle, type SrsCard } from '../lib/db'
import { loadCurrent, saveCurrent, type CurrentGame } from '../lib/games-store'
import { dueOpeningItems, loadRepertoire, type Repertoire } from '../lib/openings-store'
import type { Block } from '../lib/plan'
import { findPuzzles, mixedSet, recentIds, shuffle } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import type { DrillItem } from '../lib/repertoire'
import { bumpProgress, finishBlock, isComplete, loadSession, type Session } from '../lib/session'
import { getSettings } from '../lib/settings'
import { dueCards } from '../lib/srs'
import { dayKey } from '../lib/time'
import { CheckRun } from './CheckTraining'
import { otherMoves } from './OpeningTraining'

/** Führt die Blöcke des Tagesplans nacheinander aus. Der Stand liegt in der Datenbank. */
export default function Training() {
  const nav = useNavigate()
  const [session, setSession] = useState<Session | null | undefined>(undefined)
  const [running, setRunning] = useState(false)
  const [last, setLast] = useState<RunSummary | null>(null)
  const [minutes, setMinutes] = useState(0)
  const refresh = async () => {
    const s = await loadSession()
    setMinutes(Math.round(((await db.days.get(dayKey(Date.now())))?.seconds ?? 0) / 60))
    setSession(s)
  }
  useEffect(() => void refresh(), [])
  const block = session?.plan.blocks.find((b) => !session.done.includes(b.id))
  const home = () => nav('/')
  const start = () => { setLast(null); setRunning(true) }
  useKeys({ Enter: session && !running ? (block ? start : home) : undefined })
  if (session === undefined) return <Loading />
  if (session === null) return <Navigate to="/" replace />

  const done = async (r: RunSummary | null) => {
    await finishBlock(session.day, block!.id)
    setLast(r)
    setRunning(false)
    window.scrollTo(0, 0)
    await refresh()
  }
  if (running && block) return <BlockRun key={block.id} block={block} already={session.plan.progress[block.id] ?? 0} day={session.day} onDone={(r) => void done(r)} onExit={home} />

  const total = session.plan.blocks.length
  const n = session.done.length
  return (
    <div className="mx-auto flex min-h-[85dvh] max-w-md flex-col gap-5 p-5">
      <div className="flex items-center gap-2">
        <Button variant="ghost" className="!px-2 text-xl" aria-label="Zur Startseite" onClick={home}>✕</Button>
        <div className="flex-1"><Bar label="Fortschritt des Trainings" value={n / total} /></div>
        <span className="text-sm tabular-nums text-muted">{n} / {total}</span>
      </div>
      {isComplete(session) || !block ? (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="text-3xl font-extrabold">Training geschafft</h1>
          <CoachSays line="geschafft" seed={session.day + session.plan.round} mood="froh" />
          <p className="text-lg text-muted">{minutes >= 1 ? `Heute ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'} geübt. ` : ''}Was noch nicht saß, kommt morgen von allein wieder.</p>
          <ul className="space-y-1">{session.plan.blocks.map((b) => <li key={b.id}><span aria-hidden className="mr-2 font-bold text-good">✓</span>{b.title}</li>)}</ul>
          <Button variant="primary" className="min-h-14" onClick={home}>Fertig</Button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col justify-center gap-4">
          {last && last.total > 0 && <p className="font-semibold text-good">✓ {last.solved} von {last.total} geschafft</p>}
          <p className="text-muted">{n === 0 ? 'Zuerst' : n === total - 1 ? 'Zum Schluss' : 'Als Nächstes'}, etwa {block.minutes} {block.minutes === 1 ? 'Minute' : 'Minuten'}</p>
          <h1 className="text-4xl font-extrabold leading-tight">{block.title}</h1>
          <p className="text-lg"><b>Warum heute:</b> {block.why}</p>
          <Button variant="primary" className="min-h-14 !text-lg" onClick={start}>Los geht’s</Button>
          <Button variant="ghost" onClick={() => void done(null)}>Diesen Block auslassen</Button>
        </div>
      )}
    </div>
  )
}

function BlockRun({ block, already, day, onDone, onExit }: { block: Block; already: number; day: string; onDone: (r: RunSummary | null) => void; onExit: () => void }) {
  const left = useRef(Math.max(1, (block.count ?? 0) - already)).current
  const bump = () => void bumpProgress(day, block.id)
  const skip = () => onDone(null)
  const loadPuzzles = async (): Promise<Puzzle[]> => {
    if (block.kind === 'puzzle-review') return (await dueCards(['puzzle'])).slice(0, left).map((c) => c.puzzle!)
    const { rating } = await currentRating((await getSettings()).startRating)
    if (!block.themes) return mixedSet(rating, left)
    // Zwei Drittel an der Schwäche arbeiten, der Rest gemischt, damit das Motiv nicht verraten ist
    const exclude = await recentIds()
    const a = await findPuzzles({ rating, count: Math.ceil((left * 2) / 3), themes: block.themes, exclude })
    a.forEach((p) => exclude.add(p.id))
    return shuffle([...a, ...(await findPuzzles({ rating, count: left - a.length, exclude }))])
  }
  switch (block.kind) {
    case 'puzzle-review':
    case 'tactics':
      return <PuzzleRun load={loadPuzzles} mode={block.kind === 'tactics' ? (block.themes ? 'weakness' : 'mixed') : 'review'} title={block.title} onItem={bump} onDone={onDone} onExit={onExit} onSkip={skip} />
    case 'check':
    case 'hanging':
      return <CheckRun kind={block.kind} count={left} onItem={bump} onDone={onDone} onExit={onExit} onSkip={skip} />
    case 'opening-review':
      return <OpeningReview count={block.count ?? 20} title={block.title} onDone={onDone} onExit={onExit} />
    case 'mistake-review':
      return <MistakeReview count={block.count ?? 5} title={block.title} onDone={onDone} onExit={onExit} />
    case 'opening-new':
      return <NewLine block={block} onDone={() => onDone(null)} onExit={onExit} />
    case 'endgame':
    case 'endgame-review':
      return <EndgamePlay id={block.endgameId!} onDone={() => onDone(null)} onExit={onExit} />
    case 'game':
      return <PlanGame onDone={() => onDone(null)} onExit={onExit} />
  }
}

interface Sub { onDone: (r: RunSummary | null) => void; onExit: () => void }

function OpeningReview({ count, title, onDone, onExit }: Sub & { count: number; title: string }) {
  const [d, setD] = useState<{ rep: Repertoire; items: DrillItem[] } | null>(null)
  useEffect(() => {
    void (async () => {
      const rep = await loadRepertoire()
      const items = (await dueOpeningItems()).slice(0, count)
      // Inzwischen nichts mehr fällig (z. B. frei geübt): weiter
      if (items.length) setD({ rep, items })
      else onDone(null)
    })()
  }, [])
  return d ? <OpeningDrill items={d.items} others={otherMoves(d.rep)} title={title} onDone={onDone} onExit={onExit} /> : <Loading />
}

function MistakeReview({ count, title, onDone, onExit }: Sub & { count: number; title: string }) {
  const [cards, setCards] = useState<SrsCard[] | null>(null)
  useEffect(() => {
    void dueCards(['mistake']).then((c) => (c.length ? setCards(c.slice(0, count)) : onDone(null)))
  }, [])
  return cards ? <MistakeRun cards={cards} title={title} onDone={onDone} onExit={onExit} /> : <Loading />
}

function NewLine({ block, onDone, onExit }: { block: Block; onDone: () => void; onExit: () => void }) {
  const [rep, setRep] = useState<Repertoire | null>(null)
  useEffect(() => void loadRepertoire().then(setRep), [])
  const line = rep?.byId.get(block.openingId!)?.find((l) => l.line.id === block.lineId)?.line
  useEffect(() => {
    if (rep && !line) onDone() // Variante wurde inzwischen gelöscht
  }, [rep, line])
  return line ? <LearnLine line={line} onDone={onDone} onExit={onExit} /> : <Loading />
}

function PlanGame({ onDone, onExit }: { onDone: () => void; onExit: () => void }) {
  const [game, setGame] = useState<CurrentGame | null>(null)
  useEffect(() => {
    void (async () => {
      const old = await loadCurrent()
      if (old) return setGame(old)
      const s = await getSettings()
      const n = await db.games.where('source').equals('computer').count()
      const g: CurrentGame = { startFen: START_FEN, moves: [], myColor: n % 2 ? 'b' : 'w', level: s.botLevel, coach: s.coach, talk: s.playWith === 'coach', startedAt: Date.now() }
      await saveCurrent(g)
      setGame(g)
    })()
  }, [])
  return game ? <ComputerGame game={game} onExit={onExit} after={<Button onClick={onDone}>Weiter im Training</Button>} /> : <Loading />
}
