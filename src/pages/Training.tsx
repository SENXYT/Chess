import { useEffect, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { CoachSays } from '../components/Coach'
import { Crop } from '../components/Crop'
import { ComputerGame } from '../components/ComputerGame'
import { EndgamePlay } from '../components/EndgamePlay'
import { LearnLine } from '../components/LearnLine'
import { MistakeRun } from '../components/MistakeRun'
import { OpeningDrill } from '../components/OpeningDrill'
import { PuzzleRun, type RunSummary } from '../components/PuzzleRun'
import { Button, CloseButton, Loading } from '../components/ui'
import { useKeys } from '../components/useKeys'
import type { Picture } from '../data/bilder'
import { START_FEN } from '../lib/chess'
import { db, type Puzzle, type SrsCard } from '../lib/db'
import { loadCurrent, saveCurrent, type CurrentGame } from '../lib/games-store'
import { dueOpeningItems, loadRepertoire, type Repertoire } from '../lib/openings-store'
import { blockPicture } from '../lib/picture'
import type { Block } from '../lib/plan'
import { findPuzzles, mixedSet, recentIds, shuffle } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import type { DrillItem } from '../lib/repertoire'
import { bumpProgress, finishBlock, isSkipped, isComplete, loadSession, type Session } from '../lib/session'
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
  const [picture, setPicture] = useState<Picture | null>(null)
  useEffect(() => {
    let live = true
    setPicture(null)
    if (block) void blockPicture(block).then((p) => live && setPicture(p))
    return () => { live = false }
  }, [block?.id])
  const home = () => nav('/')
  const start = () => { setLast(null); setRunning(true) }
  useKeys({ Enter: session && !running ? (block ? start : home) : undefined })
  if (session === undefined) return <Loading />
  if (session === null) return <Navigate to="/" replace />

  const done = async (r: RunSummary | null, skipped = false) => {
    await finishBlock(session.day, block!.id, skipped)
    setLast(r)
    setRunning(false)
    window.scrollTo(0, 0)
    await refresh()
  }
  if (running && block) return <BlockRun key={block.id} block={block} already={session.plan.progress[block.id] ?? 0} day={session.day} onDone={(r) => void done(r)} onSkip={() => void done(null, true)} onExit={home} />

  const total = session.plan.blocks.length
  const n = session.plan.blocks.filter((b) => session.done.includes(b.id)).length
  const practised = session.plan.blocks.some((b) => session.done.includes(b.id) && !isSkipped(session, b.id))
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col px-6 pb-6 pt-3">
      <div className="flex items-center gap-2">
        <CloseButton label="Zur Startseite" onClick={home} />
        <div role="progressbar" aria-label="Fortschritt des Trainings" aria-valuenow={n} aria-valuemin={0} aria-valuemax={total} className="flex flex-1 gap-1">
          {session.plan.blocks.map((b, i) => <span key={b.id} className={`h-1 flex-1 rounded-full ${i < n ? 'bg-accent' : i === n ? 'bg-ink' : 'bg-line'}`} />)}
        </div>
      </div>
      {isComplete(session) || !block ? (
        <div className="flex flex-1 flex-col justify-center gap-4">
          <h1 className="text-4xl font-bold leading-tight">{practised ? 'Training geschafft' : 'Heute alles ausgelassen'}</h1>
          {practised && <CoachSays line="geschafft" seed={session.day + session.plan.round} mood="froh" />}
          <p className="text-lg text-muted">{minutes >= 1 ? `Heute ${minutes} ${minutes === 1 ? 'Minute' : 'Minuten'} geübt. ` : ''}{practised ? 'Was noch nicht saß, kommt von allein wieder.' : 'Auf „Heute“ kannst du jederzeit eine neue Runde starten.'}</p>
          <ul className="space-y-1">{session.plan.blocks.map((b) => isSkipped(session, b.id) ? <li key={b.id} className="text-muted"><span aria-hidden className="mr-2 font-bold">–</span>{b.title} (ausgelassen)</li> : <li key={b.id}><span aria-hidden className="mr-2 font-bold text-good">✓</span>{b.title}</li>)}</ul>
          <Button variant="primary" className="min-h-14" onClick={home}>Fertig</Button>
        </div>
      ) : (
        <div className="flex flex-1 flex-col gap-4">
          {picture && <div className="-mx-6 mb-2 mt-2 lg:mx-0"><Crop key={block.id} picture={picture} cols={5} rows={3} className="lg:rounded-xl" /></div>}
          {last && last.total > 0 && <p className="font-semibold text-good">✓ {last.solved} von {last.total} geschafft</p>}
          <p className="text-muted">{n === 0 ? 'Zuerst' : n === total - 1 ? 'Zum Schluss' : 'Als Nächstes'}, etwa {block.minutes} {block.minutes === 1 ? 'Minute' : 'Minuten'}</p>
          <h1 className="text-4xl font-bold leading-tight">{block.title}</h1>
          <p className="text-lg"><b>Warum heute:</b> {block.why}</p>
          <Button variant="primary" className="mt-auto min-h-14 !text-lg" onClick={start}>Los geht’s</Button>
          <Button onClick={() => void done(null, true)}>Diesen Block auslassen</Button>
        </div>
      )}
    </div>
  )
}

function BlockRun({ block, already, day, onDone, onSkip: skip, onExit }: { block: Block; already: number; day: string; onDone: (r: RunSummary | null) => void; onSkip: () => void; onExit: () => void }) {
  const left = useRef((block.count ?? 0) - already).current
  /** Steht schon als erledigt fest, auch wenn man die Seite verlässt, ohne auf „Weiter“ zu tippen */
  const settle = () => void finishBlock(day, block.id)
  const solved = useRef(already)
  const bump = () => {
    solved.current++
    void bumpProgress(day, block.id)
    if (block.count && solved.current >= block.count) settle()
  }
  // Alles war schon gelöst, nur das letzte „Weiter“ fehlte
  const full = !!block.count && left <= 0
  useEffect(() => { if (full) onDone(null) }, [])
  if (full) return <Loading />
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
      return <OpeningReview count={left} title={block.title} onItem={bump} onDone={onDone} onExit={onExit} />
    case 'mistake-review':
      return <MistakeReview count={left} title={block.title} onItem={bump} onDone={onDone} onExit={onExit} />
    case 'opening-new':
      return <NewLine block={block} onDone={() => onDone(null)} onExit={onExit} />
    case 'endgame':
    case 'endgame-review':
      return <EndgamePlay id={block.endgameId!} onSolved={settle} onDone={() => onDone(null)} onExit={onExit} />
    case 'game':
      return <PlanGame onOver={settle} onDone={() => onDone(null)} onExit={onExit} />
  }
}

interface Sub { onItem: () => void; onDone: (r: RunSummary | null) => void; onExit: () => void }

function OpeningReview({ count, title, onItem, onDone, onExit }: Sub & { count: number; title: string }) {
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
  return d ? <OpeningDrill items={d.items} others={otherMoves(d.rep)} title={title} onItem={onItem} onDone={onDone} onExit={onExit} /> : <Loading />
}

function MistakeReview({ count, title, onItem, onDone, onExit }: Sub & { count: number; title: string }) {
  const [cards, setCards] = useState<SrsCard[] | null>(null)
  useEffect(() => {
    void dueCards(['mistake']).then((c) => (c.length ? setCards(c.slice(0, count)) : onDone(null)))
  }, [])
  return cards ? <MistakeRun cards={cards} title={title} onItem={onItem} onDone={onDone} onExit={onExit} /> : <Loading />
}

function NewLine({ block, onDone, onExit }: { block: Block; onDone: () => void; onExit: () => void }) {
  const [rep, setRep] = useState<Repertoire | null>(null)
  useEffect(() => void loadRepertoire().then(setRep), [])
  const line = rep?.byId.get(block.openingId!)?.find((l) => l.line.id === block.lineId && l.state === 'neu')?.line
  useEffect(() => {
    if (rep && !line) onDone() // inzwischen schon gelernt oder gelöscht
  }, [rep, line])
  return line ? <LearnLine line={line} onDone={onDone} onExit={onExit} /> : <Loading />
}

function PlanGame({ onOver, onDone, onExit }: { onOver: () => void; onDone: () => void; onExit: () => void }) {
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
  return game ? <ComputerGame game={game} onOver={onOver} onExit={onExit} after={<Button onClick={onDone}>Weiter im Training</Button>} /> : <Loading />
}
