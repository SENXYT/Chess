import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { CoachSays } from '../components/Coach'
import { MistakeRun } from '../components/MistakeRun'
import type { RunSummary } from '../components/PuzzleRun'
import { Button, Loading } from '../components/ui'
import { gameMoves, mistakesOf } from '../lib/analysis'
import { db, type SrsCard } from '../lib/db'
import { shuffle } from '../lib/puzzles'
import { getSettings } from '../lib/settings'
import { dueCards, ensureCard } from '../lib/srs'

export default function MistakeTraining() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const game = params.get('partie')
  const [cards, setCards] = useState<SrsCard[] | null>(null)
  const [done, setDone] = useState<RunSummary | null>(null)
  const [round, setRound] = useState(0)
  const [left, setLeft] = useState(0)
  useEffect(() => {
    void (async () => {
      if (game) {
        const g = await db.games.get(game)
        if (!g) return setCards([])
        const out: SrsCard[] = []
        for (const x of mistakesOf(g, gameMoves(g))) out.push(await ensureCard(x.id, 'mistake', { mistake: x.data }))
        return setCards(out)
      }
      const due = await dueCards(['mistake'])
      const { mistakeRound } = await getSettings()
      setCards(due.length ? due.slice(0, mistakeRound || undefined) : shuffle(await db.cards.where('kind').equals('mistake').toArray()).slice(0, 8))
    })()
  }, [game, round])
  const finish = async (r: RunSummary) => {
    setLeft(game ? 0 : (await dueCards(['mistake'])).length)
    setDone(r)
  }
  const back = () => nav(game ? `/partien/${encodeURIComponent(game)}` : '/partien')
  if (!cards) return <Loading />
  if (done || !cards.length)
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-4xl font-extrabold">{done ? `${done.solved} von ${done.total} verbessert` : 'Keine Fehler zum Üben'}</h1>
        {done && done.total > 0 && <CoachSays line={done.solved * 2 >= done.total ? 'richtig' : 'verlorenRunde'} seed={`${done.solved}/${done.total}`} mood={done.solved * 2 >= done.total ? 'froh' : 'normal'} />}
        <p className="text-muted">{done ? 'Diese Stellungen kommen wieder, damit dir der Fehler nicht noch einmal passiert.' : 'Analysiere zuerst eine Partie.'}</p>
        {left > 0 && <Button variant="primary" onClick={() => { setCards(null); setDone(null); setRound(round + 1) }}>Noch eine Runde</Button>}
        <Button variant={left > 0 ? 'secondary' : 'primary'} onClick={back}>Fertig</Button>
      </div>
    )
  return <MistakeRun cards={cards} title="Eigene Fehler" onDone={(r) => void finish(r)} onExit={back} />
}
