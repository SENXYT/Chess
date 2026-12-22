import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { MistakeRun } from '../components/MistakeRun'
import type { RunSummary } from '../components/PuzzleRun'
import { Button, Loading } from '../components/ui'
import { gameMoves, mistakesOf } from '../lib/analysis'
import { db, type SrsCard } from '../lib/db'
import { shuffle } from '../lib/puzzles'
import { dueCards, ensureCard } from '../lib/srs'

export default function MistakeTraining() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const game = params.get('partie')
  const [cards, setCards] = useState<SrsCard[] | null>(null)
  const [done, setDone] = useState<RunSummary | null>(null)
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
      setCards(due.length ? due.slice(0, 20) : shuffle(await db.cards.where('kind').equals('mistake').toArray()).slice(0, 8))
    })()
  }, [game])
  const back = () => nav(game ? `/partien/${encodeURIComponent(game)}` : '/partien')
  if (!cards) return <Loading />
  if (done || !cards.length)
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-3xl font-bold">{done ? `${done.solved} von ${done.total} verbessert` : 'Keine Fehler zum Üben'}</h1>
        <p className="text-muted">{done ? 'Diese Stellungen kommen wieder, damit dir der Fehler nicht noch einmal passiert.' : 'Analysiere zuerst eine Partie.'}</p>
        <Button variant="primary" onClick={back}>Fertig</Button>
      </div>
    )
  return <MistakeRun cards={cards} title="Eigene Fehler" onDone={setDone} onExit={back} />
}
