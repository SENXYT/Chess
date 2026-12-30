import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { LearnLine } from '../components/LearnLine'
import { OpeningDrill } from '../components/OpeningDrill'
import { PlayGame, type BookMove } from '../components/PlayGame'
import type { RunSummary } from '../components/PuzzleRun'
import { Button, Finish, LinkButton, Loading } from '../components/ui'
import { runQueue } from '../lib/analysis'
import { loadReplies, punishItems } from '../lib/antworten'
import { START_FEN } from '../lib/chess'
import { db } from '../lib/db'
import { storeComputerGame } from '../lib/games-store'
import { dueOpeningItems, learnedItems, loadRepertoire, useRepertoire, type Repertoire } from '../lib/openings-store'
import { cardId, isKnown, positionBook, type DrillItem, type Line } from '../lib/repertoire'
import { useSettings } from '../lib/settings'
import { ensureCard } from '../lib/srs'

/** Züge derselben Stellung aus anderen Eröffnungen, z. B. 1. d4 statt 1. e4 */
export function otherMoves(rep: Repertoire) {
  const book = positionBook(rep.openings.filter((o) => o.mode !== 'aus').flatMap((o) => o.lines.map((l) => l.line)))
  const names = new Map(rep.openings.map((o) => [o.def.id, o.def.name]))
  const lines = new Map(rep.openings.flatMap((o) => o.lines.map((l) => [l.line.id, l.line.name] as const)))
  return (key: string, color: string) => (book.get(`${color}|${key}`) ?? []).filter((m) => m.mine).map((m) => ({ san: m.san, openingId: m.openingId, name: names.get(m.openingId) ?? '', line: lines.get(m.lineId) ?? '' }))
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

const DRILL_ROUND = 15
export function DrillPage() {
  const [params] = useSearchParams()
  const nav = useNavigate()
  const id = params.get('eroeffnung')
  const [data, setData] = useState<{ items: DrillItem[]; rep: Repertoire } | null>(null)
  const [done, setDone] = useState<RunSummary | null>(null)
  const [round, setRound] = useState(0)
  useEffect(() => {
    void (async () => {
      const rep = await loadRepertoire()
      setData({ rep, items: id ? learnedItems(rep.byId.get(id) ?? []) : await dueOpeningItems() })
    })()
  }, [id])
  const back = () => nav(id ? `/eroeffnungen/${id}` : '/eroeffnungen')
  if (!data) return <Loading />
  // Eine ganze Eröffnung kann über 70 Stellungen haben: in Runden aufteilen
  const items = id ? data.items.slice(round * DRILL_ROUND, (round + 1) * DRILL_ROUND) : data.items
  const more = !!id && done !== null && data.items.length > (round + 1) * DRILL_ROUND
  if (done || !data.items.length)
    return (
      <Finish title={done ? `${done.solved} von ${done.total} gewusst` : 'Heute ist nichts fällig'}>
        <p className="text-muted">{done ? (done.solved === done.total ? 'Alles kommt von allein wieder, bevor du es vergisst.' : 'Was nicht saß, kommt morgen wieder.') : 'Lerne eine neue Variante oder komm morgen wieder.'}</p>
        {more && <Button variant="primary" onClick={() => { setDone(null); setRound(round + 1) }}>Noch eine Runde</Button>}
        <Button variant={more ? 'secondary' : 'primary'} onClick={back}>Fertig</Button>
      </Finish>
    )
  return <OpeningDrill key={round} items={items} others={otherMoves(data.rep)} title="Abfragen" onDone={setDone} onExit={back} />
}

const PUNISH_ROUND = 10
/** Fehler, die Gegner in den gelernten Varianten wirklich oft machen */
export function PunishPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const [left, setLeft] = useState<DrillItem[] | null | undefined>(undefined)
  const [round, setRound] = useState(0)
  const [done, setDone] = useState<RunSummary | null>(null)
  useEffect(() => {
    void Promise.all([loadRepertoire(), loadReplies()]).then(([rep, all]) => {
      const o = rep.openings.find((x) => x.def.id === id)
      setLeft(o ? punishItems(o.lines.filter(isKnown).map((l) => l.line), all, o.def.name) : null)
    }).catch(() => setLeft(null))
  }, [id])
  const back = () => nav(`/eroeffnungen/${id}`)
  if (left === undefined) return <Loading />
  if (!left?.length) return <Navigate to={`/eroeffnungen/${id}`} replace />
  const items = left.slice(round * PUNISH_ROUND, (round + 1) * PUNISH_ROUND), more = left.length > (round + 1) * PUNISH_ROUND
  if (done)
    return (
      <Finish title={`${done.solved} von ${done.total} bestraft`}>
        <p className="text-muted">Diese Fehler machen Gegner auf deinem Niveau wirklich.</p>
        {more && <Button variant="primary" onClick={() => { setRound(round + 1); setDone(null) }}>Noch eine Runde</Button>}
        <Button variant={more ? 'secondary' : 'primary'} onClick={back}>Fertig</Button>
      </Finish>
    )
  return <OpeningDrill key={round} punish items={items} others={() => []} title="Fehler bestrafen" onDone={setDone} onExit={back} />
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
      if (!isKnown(l)) continue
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
        if (moves.length >= 10) void storeComputerGame({ startFen: START_FEN, moves, myColor: color, level: s.botLevel, coach: s.coach, openingId: o.def.id, startedAt: at }, result).then((x) => { setGameId(x); void runQueue() })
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
