import { useLiveQuery } from 'dexie-react-hooks'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { EndgamePlay } from '../components/EndgamePlay'
import { Button, LinkButton, Loading, Page, Panel } from '../components/ui'
import { endgameById, ENDGAMES } from '../data/endgames'
import { db } from '../lib/db'
import { isDone, solvedPositions, stage2Open } from '../lib/endgames-store'
import { useState } from 'react'

export default function Endgames() {
  const results = useLiveQuery(() => db.endgameResults.toArray(), [])
  const [early, setEarly] = useState(false)
  if (!results) return <Loading />
  const solved = solvedPositions(results)
  const open2 = stage2Open(solved)
  const card = (e: (typeof ENDGAMES)[number]) => (
    <Panel key={e.id} title={e.name} aside={isDone(e, solved) ? <span className="font-semibold text-good">✓ geschafft</span> : undefined}>
      <ul className="space-y-2">
        {e.positions.map((p, i) => {
          const ok = solved.has(`${e.id}:${i}`)
          return (
            <li key={i} className="flex items-center gap-3">
              <span aria-hidden className={`w-5 text-center font-bold ${ok ? 'text-good' : 'text-muted'}`}>{ok ? '✓' : i + 1}</span>
              <span className="flex-1">{p.goal === 'win' ? 'Gewinnen' : 'Remis halten'}<span className="block text-sm text-muted">{p.task}</span></span>
              <LinkButton to={`/endspiele/${e.id}/${i}`}>{ok ? 'Wiederholen' : 'Üben'}</LinkButton>
            </li>
          )
        })}
      </ul>
    </Panel>
  )
  return (
    <Page title="Endspiele" lead="Wenige Figuren, klare Regeln. Wer diese Stellungen kann, gewinnt gewonnene Partien auch wirklich." back="/ueben">
      <div className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-2">{ENDGAMES.filter((e) => e.stage === 1).map(card)}</div>
      <h2 className="mb-3 mt-8 text-xl font-bold">Für später</h2>
      {open2 || early ? (
        <div className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-2">{ENDGAMES.filter((e) => e.stage === 2).map(card)}</div>
      ) : (
        <div className="space-y-3">
          <p className="text-muted">Dame gegen Bauer und zwei wichtige Turmendspiele. Sie öffnen sich, wenn du alle Grundlagen oben geschafft hast.</p>
          <Button onClick={() => setEarly(true)}>Trotzdem anzeigen</Button>
        </div>
      )}
    </Page>
  )
}

export function EndgamePage() {
  const { id, n } = useParams()
  const nav = useNavigate()
  const e = endgameById(id ?? '')
  if (!e?.positions[Number(n)]) return <Navigate to="/endspiele" replace />
  return <EndgamePlay key={`${id}:${n}`} id={`${id}:${n}`} onDone={() => nav('/endspiele')} onExit={() => nav('/endspiele')} />
}
