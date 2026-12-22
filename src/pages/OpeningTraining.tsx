import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LearnLine } from '../components/LearnLine'
import { OpeningDrill } from '../components/OpeningDrill'
import { PlayGame, type BookMove } from '../components/PlayGame'
import type { RunSummary } from '../components/PuzzleRun'
import { Button, LinkButton, Loading } from '../components/ui'
import { START_FEN } from '../lib/chess'
import { db } from '../lib/db'
import { storeComputerGame } from '../lib/games-store'
import { dueOpeningItems, learnedItems, loadRepertoire, useRepertoire, type Repertoire } from '../lib/openings-store'
import { cardId, positionBook, type DrillItem, type Line } from '../lib/repertoire'
import { useSettings } from '../lib/settings'
import { ensureCard } from '../lib/srs'

/** Züge derselben Stellung aus anderen Eröffnungen, z. B. 1. d4 statt 1. e4 */
export function otherMoves(rep: Repertoire) {
  const book = positionBook(rep.openings.filter((o) => o.unlocked).flatMap((o) => o.lines.map((l) => l.line)))
  const names = new Map(rep.openings.map((o) => [o.def.id, o.def.name]))
  return (key: string, color: string) => (book.get(`${color}|${key}`) ?? []).filter((m) => m.mine).map((m) => ({ san: m.san, name: names.get(m.openingId) ?? '' }))
}

export function LearnPage() {
  const { id, line } = useParams()
  const nav = useNavigate()
  const rep = useRepertoire()
  const fixed = useRef<Line | null>(null) // während des Lernens nicht austauschen
  if (!rep) return <Loading />
  fixed.current ??= rep.byId.get(id ?? '')?.find((l) => l.line.id === line)?.line ?? null
  if (!fixed.current) return <Navigate to="/eroeffnungen" replace />
  const back = () => nav(`/eroeffnungen/${id}`)
  return <LearnLine line={fixed.current} onDone={back} onExit={back} />
}

export function DrillPage() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const id = params.get('eroeffnung')
  const [data, setData] = useState<{ items: DrillItem[]; rep: Repertoire } | null>(null)
  const [done, setDone] = useState<RunSummary | null>(null)
  useEffect(() => {
    void (async () => {
      const rep = await loadRepertoire()
      setData({ rep, items: id ? learnedItems(rep.byId.get(id) ?? []) : await dueOpeningItems() })
    })()
  }, [id])
  const back = () => nav(id ? `/eroeffnungen/${id}` : '/eroeffnungen')
  if (!data) return <Loading />
  if (done || !data.items.length)
    return (
      <div className="mx-auto flex min-h-[70dvh] max-w-md flex-col justify-center gap-4 p-6">
        <h1 className="text-3xl font-bold">{done ? `${done.solved} von ${done.total} gewusst` : 'Heute ist nichts fällig'}</h1>
        <p className="text-muted">{done ? (done.solved === done.total ? 'Die Abstände bis zur nächsten Abfrage werden länger.' : 'Was nicht saß, kommt morgen wieder.') : 'Lerne eine neue Variante oder komm morgen wieder.'}</p>
        <Button variant="primary" onClick={back}>Fertig</Button>
      </div>
    )
  return <OpeningDrill items={data.items} others={otherMoves(data.rep)} title="Abfragen" onDone={setDone} onExit={back} />
}

export function RealPage() {
  const { id } = useParams()
  const nav = useNavigate()
  const s = useSettings()
  const [rep, setRep] = useState<Repertoire | null>(null)
  const [round, setRound] = useState(0)
  const [gameId, setGameId] = useState<string | null>(null)
  const stats = useRef({ correct: 0, total: 0, at: Date.now() })
  useEffect(() => {
    void loadRepertoire().then(setRep)
  }, [])
  const o = rep?.openings.find((x) => x.def.id === id)
  const book = useMemo(() => {
    const m = new Map<string, BookMove[]>()
    for (const l of o?.lines ?? []) {
      if (l.state !== 'gelernt' && l.state !== 'sicher') continue
      for (const st of l.line.steps) {
        const list = m.get(st.key) ?? []
        if (!list.some((x) => x.san === st.san)) list.push({ san: st.san, why: st.why, mine: st.mine })
        m.set(st.key, list)
      }
    }
    return m
  }, [o])
  if (!rep || !s) return <Loading />
  if (!o || !book.size) return <Navigate to={`/eroeffnungen/${id ?? ''}`} replace />
  const color = o.def.color
  return (
    <PlayGame
      key={round}
      startFen={START_FEN}
      myColor={color}
      level={s.botLevel}
      coach={s.coach}
      title={`Ernstfall: ${o.def.name}`}
      book={book}
      onBookMove={(key, expected, _played, ok) => {
        stats.current.total++
        if (ok) stats.current.correct++
        else {
          const san = expected[0]!.san
          void ensureCard(cardId(color, key, san), 'opening', { opening: { color, openingId: o.def.id, key, san } }, 'again')
        }
      }}
      onOver={(result, moves) => {
        const { correct, total, at } = stats.current
        const outcome = result === '1/2-1/2' ? 'draw' : (result === '1-0') === (color === 'w') ? 'win' : 'loss'
        void db.openingResults.add({ at: Date.now(), openingId: o.def.id, correct, total, mode: 'real', outcome })
        if (moves.length >= 10) void storeComputerGame({ startFen: START_FEN, moves, myColor: color, level: s.botLevel, coach: s.coach, openingId: o.def.id, startedAt: at }, result).then(setGameId)
      }}
      onExit={() => nav(`/eroeffnungen/${id}`)}
      after={
        <div className="flex flex-wrap gap-2">
          {gameId && <LinkButton variant="primary" to={`/partien/${encodeURIComponent(gameId)}`}>Partie ansehen und lernen</LinkButton>}
          <Button onClick={() => { stats.current = { correct: 0, total: 0, at: Date.now() }; setGameId(null); setRound(round + 1) }}>Noch einmal</Button>
        </div>
      }
    />
  )
}
