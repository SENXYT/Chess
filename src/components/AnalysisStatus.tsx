import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { isAnalysing, onAnalysis, pauseAnalysis, resumeAnalysis } from '../lib/analysis'
import { db } from '../lib/db'
import { Bar, Button } from './ui'

/** Fortschritt der Hintergrundanalyse mit Pause und Fortsetzen. */
export function AnalysisStatus() {
  const [on, setOn] = useState(isAnalysing())
  useEffect(() => onAnalysis(() => setOn(isAnalysing())), [])
  const q = useLiveQuery(async () => {
    const rows = await db.games.where('state').equals('running').toArray()
    const total = rows.reduce((n, g) => n + g.moves.length + 1, 0)
    return { games: rows.length, done: rows.reduce((n, g) => n + g.evals.length, 0), total }
  }, [])
  if (!q?.games) return null
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-sunken p-4">
      <div className="flex-1">
        <p className="mb-1 font-semibold">{on ? 'Analyse läuft' : 'Analyse pausiert'}: noch {q.games} {q.games === 1 ? 'Partie' : 'Partien'}</p>
        <Bar label="Fortschritt der Analyse" value={q.total ? q.done / q.total : 0} />
      </div>
      <Button className="bg-surface!" onClick={() => void (on ? pauseAnalysis() : resumeAnalysis())}>{on ? 'Pause' : 'Fortsetzen'}</Button>
    </div>
  )
}
