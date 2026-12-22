import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Board, type Arrow } from '../components/Board'
import { EvalChart } from '../components/Charts'
import { EvalBar } from '../components/EvalBar'
import { useKeys } from '../components/useKeys'
import { BackLink, BoardLayout, Button, LinkButton, Loading, Note, Panel } from '../components/ui'
import { openingById } from '../data/openings'
import { gameMoves, queueGames } from '../lib/analysis'
import { colorName, formatLine, START_FEN, toGerman } from '../lib/chess'
import { db } from '../lib/db'
import { CLASS_INFO, scoreOf, winPercent } from '../lib/eval'
import { outcomeOf } from './Games'

export default function GameDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const g = useLiveQuery(async () => (await db.games.get(id ?? '')) ?? null, [id])
  const [ply, setPly] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const go = (n: number) => setPly(Math.max(0, Math.min(moves.length, n)))
  useKeys({ ArrowLeft: () => go(ply - 1), ArrowRight: () => go(ply + 1), Home: () => go(0), End: () => go(moves.length) })
  if (g === undefined) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const start = g.startFen ?? START_FEN
  const cur = ply > 0 ? moves[ply - 1]! : null
  const fen = cur?.after ?? start
  const r = g.report
  const cls = r && cur ? r.classes[ply - 1]! : null
  const moment = r?.moments.find((m) => m.ply === ply - 1)
  const bestBefore = ply > 0 ? g.evals[ply - 1] : undefined
  const isError = cls === 'mistake' || cls === 'blunder' || cls === 'inaccuracy'
  const arrows: Arrow[] = isError && bestBefore?.best ? [{ from: bestBefore.best.slice(0, 2), to: bestBefore.best.slice(2, 4), color: 'green' }] : []
  const jump = (dir: 1 | -1) => {
    const list = (r?.moments ?? []).map((m) => m.ply + 1)
    const t = dir === 1 ? list.find((p) => p > ply) : [...list].reverse().find((p) => p < ply)
    if (t !== undefined) go(t)
  }
  const swap = async () => {
    // Andere Seite: Auswertung neu aus den gespeicherten Bewertungen ableiten
    await db.cards.where('id').startsWith(`mi:${g.id}:`).delete()
    await db.games.update(g.id, { myColor: g.myColor === 'w' ? 'b' : 'w', report: undefined, state: 'pending' })
    if (g.state !== 'pending') await queueGames([g.id])
  }

  return (
    <BoardLayout
      top={<><BackLink to="/partien" /><div className="min-w-0 flex-1"><h1 className="truncate font-bold">{g.white} – {g.black}</h1><p className="truncate text-sm text-muted">{outcomeOf(g)} mit {colorName(g.myColor)}{g.openingName ? `, ${g.openingName}` : ''}</p></div></>}
      board={<Board fen={fen} orientation={g.myColor} lastMove={cur ? [cur.from, cur.to] : null} arrows={arrows} marks={isError && cur ? { [cur.to]: 'bad' } : undefined} />}
    >
      {g.evals[ply] && <EvalBar score={ply === moves.length && !g.evals[ply].best && Math.abs(g.evals[ply].cp ?? 0) === 10_000 ? { cp: null, mate: g.evals[ply].cp! > 0 ? 1 : -1 } : scoreOf(g.evals[ply])} />}
      <div className="grid grid-cols-4 gap-2">
        <Button aria-label="Voriger Fehler" disabled={!r?.moments.some((m) => m.ply + 1 < ply)} onClick={() => jump(-1)}>⏮ ??</Button>
        <Button aria-label="Zug zurück" disabled={ply === 0} onClick={() => go(ply - 1)}>◀</Button>
        <Button aria-label="Zug vor" disabled={ply === moves.length} onClick={() => go(ply + 1)}>▶</Button>
        <Button aria-label="Nächster Fehler" disabled={!r?.moments.some((m) => m.ply + 1 > ply)} onClick={() => jump(1)}>?? ⏭</Button>
      </div>
      {cur && cls && (
        <Note tone={CLASS_INFO[cls].tone === 'muted' ? 'info' : CLASS_INFO[cls].tone} title={`${toGerman(cur.san)}: ${CLASS_INFO[cls].name}`}>
          {moment?.text.map((t) => <p key={t}>{t}</p>)}
          {isError && bestBefore && bestBefore.pv.length > 0 && <p>Besser: {formatLine(cur.before, bestBefore.pv, 5)}</p>}
        </Note>
      )}
      {r && r.leftBookAt !== null && ply === r.leftBookAt + 1 && (
        <Note tone="info" title="Hier hast du dein Repertoire verlassen">
          <p>Vorgesehen war {r.bookExpected.map(toGerman).join(' oder ')}{r.openingId ? ` (${openingById(r.openingId)?.name})` : ''}.</p>
        </Note>
      )}
      {r && (
        <>
          <EvalChart wins={g.evals.map((e) => winPercent(scoreOf(e)))} ply={ply} onSelect={go} moments={r.moments.map((m) => ({ ply: m.ply, bad: m.cls === 'blunder', label: CLASS_INFO[m.cls].mark }))} />
          <Panel>
            <dl className="grid grid-cols-4 gap-2 text-center">
              {([['Genauigkeit', `${Math.round(r.accuracy)} %`], ['Ungenau ?!', r.inaccuracies], ['Fehler ?', r.mistakes], ['Patzer ??', r.blunders]] as const).map(([k, v]) => (
                <div key={k} className="flex flex-col-reverse"><dt className="text-xs text-muted">{k}</dt><dd className="text-xl font-bold tabular-nums">{v}</dd></div>
              ))}
            </dl>
            {r.leftBookAt !== null && <p className="mt-3 text-sm">Repertoire verlassen in <button className="font-semibold text-accent underline" onClick={() => go(r.leftBookAt! + 1)}>Zug {moves[r.leftBookAt]!.before.split(' ')[5]}</button>.</p>}
          </Panel>
          {r.moments.length > 0 && <LinkButton variant="primary" to={`/partien/fehler?partie=${encodeURIComponent(g.id)}`}>{r.moments.length === 1 ? 'Den Fehler' : `Die ${r.moments.length} Fehler`} selbst verbessern</LinkButton>}
        </>
      )}
      {g.state === 'running' && <AnalysisStatus />}
      {g.state === 'pending' && <Button variant="primary" onClick={() => void queueGames([g.id])}>Partie analysieren</Button>}
      <div className="flex max-h-56 flex-wrap gap-1 overflow-y-auto" aria-label="Zugliste">
        {moves.map((m, i) => {
          const c = r?.classes[i]
          const mark = c && ['inaccuracy', 'mistake', 'blunder'].includes(c) ? CLASS_INFO[c].mark : ''
          return (
            <button key={i} onClick={() => go(i + 1)} aria-current={i + 1 === ply} className={`min-h-9 rounded-lg px-2 ${i + 1 === ply ? 'bg-accent text-accent-ink' : 'hover:bg-accent-soft'}`}>
              {m.color === 'w' ? `${m.before.split(' ')[5]}. ` : ''}{toGerman(m.san)}{mark && <b className={i + 1 === ply ? '' : mark === '?!' ? 'text-warn' : 'text-bad'}>{mark}</b>}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <LinkButton to={`/analyse?fen=${encodeURIComponent(fen)}&seite=${g.myColor}`}>Stellung untersuchen</LinkButton>
        {g.source === 'pgn' && <Button onClick={() => void swap()}>Ich war {colorName(g.myColor === 'w' ? 'b' : 'w')}</Button>}
        {confirm ? (
          <Button variant="danger" onClick={async () => { await db.cards.where('id').startsWith(`mi:${g.id}:`).delete(); await db.games.delete(g.id); nav('/partien') }}>Wirklich löschen</Button>
        ) : (
          <Button variant="ghost" onClick={() => setConfirm(true)}>Partie löschen</Button>
        )}
      </div>
      {g.url && <a className="text-sm font-semibold text-accent underline" href={g.url} target="_blank" rel="noreferrer">Im Original ansehen</a>}
    </BoardLayout>
  )
}
