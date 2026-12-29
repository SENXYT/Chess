import { useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { PuzzleRun, RunResult, type RunSummary } from '../components/PuzzleRun'
import { Loading } from '../components/ui'
import { OPENING_TAGS } from '../data/opening-tags'
import { themeOf } from '../data/themes'
import { db, type AttemptMode, type Puzzle } from '../lib/db'
import { findPuzzles, mixedSet, recentIds } from '../lib/puzzles'
import { currentRating } from '../lib/rating'
import { useSettings } from '../lib/settings'
import { dueCards } from '../lib/srs'
import { findWeaknesses } from '../lib/weakness'

const COUNT = 10

export async function weaknessSet(rating: number, count: number): Promise<Puzzle[]> {
  const weak = findWeaknesses(await db.attempts.toArray(), await db.games.toArray(), rating).filter((w) => w.kind === 'motif').slice(0, 3)
  if (!weak.length) return mixedSet(rating, count)
  return findPuzzles({ rating, count, themes: weak.map((w) => w.key), exclude: await recentIds() })
}

export default function TacticsTrain() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const s = useSettings()
  const [round, setRound] = useState(0)
  const [done, setDone] = useState<RunSummary | null>(null)
  if (!s) return <Loading />
  const motif = params.get('motiv')
  const opening = params.get('eroeffnung')
  const modus = params.get('modus')
  const back = opening ? `/eroeffnungen/${opening}` : '/taktik'
  const mode: AttemptMode = modus === 'wiederholen' ? 'review' : modus === 'schwaechen' ? 'weakness' : opening ? 'opening' : motif ? 'theme' : 'mixed'
  const title = modus === 'wiederholen' ? 'Wiederholung' : modus === 'schwaechen' ? 'Schwächentraining' : motif ? (themeOf(motif)?.name ?? 'Motiv') : opening ? 'Taktik zur Eröffnung' : 'Gemischt'
  const load = async (): Promise<Puzzle[]> => {
    if (mode === 'review') return (await dueCards(['puzzle'])).slice(0, COUNT).map((c) => c.puzzle!)
    const { rating } = await currentRating(s.startRating)
    if (mode === 'weakness') return weaknessSet(rating, COUNT)
    if (motif) return findPuzzles({ rating, count: COUNT, themes: [motif], exclude: await recentIds() })
    if (opening) return findPuzzles({ rating, count: COUNT, openings: OPENING_TAGS[opening] ?? [], exclude: await recentIds() })
    return mixedSet(rating, COUNT)
  }
  if (done)
    return (
      <RunResult
        s={done}
        rated={mode !== 'review'}
        onAgain={mode === 'review' ? undefined : () => { setDone(null); setRound(round + 1) }}
        onExit={() => nav(back)}
      />
    )
  return <PuzzleRun key={round} load={load} mode={mode} title={title} onDone={setDone} onExit={() => nav(back)} />
}
