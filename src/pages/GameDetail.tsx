import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Board, type Arrow } from '../components/Board'
import { EvalChart } from '../components/Charts'
import { EvalBar } from '../components/EvalBar'
import { useLinePlayer } from '../components/LinePlayer'
import { ClassBadge, MoveList } from '../components/Moves'
import { useKeys } from '../components/useKeys'
import { BackLink, BoardLayout, Button, LinkButton, Loading, Note, Panel } from '../components/ui'
import { openingById } from '../data/openings'
import { gameMoves, queueGames } from '../lib/analysis'
import { colorName, START_FEN, tryMove, uciOf } from '../lib/chess'
import { db, type MoveClass } from '../lib/db'
import { CLASS_INFO, CLASS_ORDER, forColor, isErrorClass, scoreOf, winPercent } from '../lib/eval'
import { explainGood, explainMistake } from '../lib/explain'
import { moveWords } from '../lib/words'
import { outcomeOf } from './Games'

const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : `${Math.round(x)} %`)

export default function GameDetail() {
  const { id } = useParams()
  const nav = useNavigate()
  const g = useLiveQuery(async () => (await db.games.get(id ?? '')) ?? null, [id])
  const [ply, setPly] = useState(0)
  const [confirm, setConfirm] = useState(false)
  const moves = useMemo(() => (g ? gameMoves(g) : []), [g?.id, g?.moves.length])
  const go = (n: number) => setPly(Math.max(0, Math.min(moves.length, n)))
  const player = useLinePlayer(g?.myColor ?? 'w', `${g?.id}:${ply}`)
  useKeys({ ArrowLeft: () => go(ply - 1), ArrowRight: () => go(ply + 1), Home: () => go(0), End: () => go(moves.length) })
  if (g === undefined) return <Loading />
  if (g === null) return <Navigate to="/partien" replace />
  const start = g.startFen ?? START_FEN
  const cur = ply > 0 ? moves[ply - 1]! : null
  const fen = cur?.after ?? start
  const r = g.report
  const cls = r && cur ? r.classes[ply - 1]! : null
  const me = g.myColor
  const evBefore = ply > 0 ? g.evals[ply - 1] : undefined
  const evNow = g.evals[ply]
  const isError = isErrorClass(cls) || cls === 'inaccuracy'
  const best = evBefore?.best ? tryMove(cur!.before, evBefore.best) : null
  const better = isError && best && best.san !== cur!.san ? best : null
  const reply = evNow?.best ? tryMove(fen, evNow.best) : null
  // Grün = das wäre besser gewesen, Rot = so antwortet der andere darauf
  const arrows: Arrow[] = [
    ...(better ? [{ from: better.from, to: better.to, color: 'green' as const }] : []),
    ...(isError && reply ? [{ from: reply.from, to: reply.to, color: 'red' as const }] : []),
  ]
  const bad = isError && cur && evBefore && evNow
    ? explainMistake({ fen: cur.before, played: uciOf(cur), bestPv: evBefore.pv, replyPv: evNow.pv, before: forColor(scoreOf(evBefore), cur.color), after: forColor(scoreOf(evNow), cur.color), me }).text
    : []
  const why = better ? explainGood(cur!.before, evBefore!.pv, forColor(scoreOf(evBefore!), cur!.color), me) : []
  const good = cur && cls && !isError ? explainGood(cur.before, [uciOf(cur), ...(evNow?.pv ?? [])], null, me) : []
  const chance = (e: typeof evNow) => Math.round(winPercent(forColor(scoreOf(e!), me)))
  const who = cur?.color === me ? 'Du' : 'Gegner'
  const worst = r?.moments.reduce<(typeof r.moments)[number] | null>((a, m) => (!a || r.losses[m.ply]! > r.losses[a.ply]! ? m : a), null)
  const mineIs = (c: MoveClass) => r?.classes.findIndex((x, i) => x === c && moves[i]!.color === me) ?? -1
  const top = mineIs('brilliant') >= 0 ? mineIs('brilliant') : mineIs('great')
  /** Springt zum nächsten Zug dieser Art; nach dem letzten wieder von vorn. */
  const jumpTo = (c: MoveClass, mine: boolean) => {
    const hits = r!.classes.flatMap((x, i) => (x === c && (moves[i]!.color === me) === mine ? [i + 1] : []))
    go(hits.find((p) => p > ply) ?? hits[0]!)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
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
      board={
        <Board
          fen={fen}
          orientation={me}
          lastMove={cur ? [cur.from, cur.to] : null}
          arrows={arrows}
          badge={cur && cls && !player.active ? { square: cur.to, cls } : undefined}
          {...player.board}
        />
      }
    >
      {player.panel}
      {!player.active && (
        <>
          {evNow && <EvalBar score={ply === moves.length && !evNow.best && Math.abs(evNow.cp ?? 0) === 10_000 ? { cp: null, mate: evNow.cp! > 0 ? 1 : -1 } : scoreOf(evNow)} />}
          <div className="grid grid-cols-4 gap-2">
            <Button aria-label="Voriger Fehler" disabled={!r?.moments.some((m) => m.ply + 1 < ply)} onClick={() => jump(-1)}>⏮ ??</Button>
            <Button aria-label="Zug zurück" disabled={ply === 0} onClick={() => go(ply - 1)}>◀</Button>
            <Button aria-label="Zug vor" disabled={ply === moves.length} onClick={() => go(ply + 1)}>▶</Button>
            <Button aria-label="Nächster Fehler" disabled={!r?.moments.some((m) => m.ply + 1 > ply)} onClick={() => jump(1)}>?? ⏭</Button>
          </div>
          {cur && cls && (
            <Note tone={{ top: 'good', good: 'good', warn: 'warn', bad: 'bad', muted: 'info' }[CLASS_INFO[cls].tone] as 'good' | 'warn' | 'bad' | 'info'} icon={CLASS_INFO[cls].mark} title={`${who}: ${moveWords(cur)}`}>
              <p><b>{CLASS_INFO[cls].name}.</b> {isError ? '' : CLASS_INFO[cls].what}{cls === 'brilliant' && ' Drück auf „Wie geht es weiter?“, dann siehst du, warum.'}</p>
              {bad.map((t) => <p key={t}>{t}</p>)}
              {good.map((t) => <p key={t}>{t}</p>)}
              {isError && evBefore && evNow && <p>{cur.color === me ? 'Deine Gewinnchance fällt' : 'Deine Gewinnchance steigt'} von {chance(evBefore)} % auf {chance(evNow)} %.{bad.length === 0 && ' Einen einzelnen klaren Grund gibt es nicht. Sieh dir an, wie es weitergeht.'}</p>}
            </Note>
          )}
          {better && (
            <Note tone="good" title={`Besser war: ${moveWords(better)}`}>
              {why.map((t) => <p key={t}>{t}</p>)}
              <p className="text-sm text-muted">Grüner Pfeil: der bessere Zug.{reply ? ` Roter Pfeil: so antwortet ${cur!.color === me ? 'der Gegner' : 'man am besten'} auf den gespielten.` : ''}</p>
            </Note>
          )}
          {evNow && evNow.pv.length > 0 && (
            <div className={`grid grid-cols-1 gap-2 ${better ? 'sm:grid-cols-2' : ''}`}>
              {better && <Button onClick={() => player.start({ title: 'So wäre es besser gegangen', fen: cur!.before, moves: evBefore!.pv })}>▶ Besseren Zug zeigen</Button>}
              <Button onClick={() => player.start({ title: 'So geht es wahrscheinlich weiter', fen, moves: evNow.pv })}>▶ Wie geht es weiter?</Button>
            </div>
          )}
          {r && r.leftBookAt !== null && ply === r.leftBookAt + 1 && cur && (
            <Note tone="info" title="Hier hast du deine gelernte Eröffnung verlassen">
              <p>Gelernt hast du: {r.bookExpected.map((x) => tryMove(cur.before, x)).filter((x) => !!x).map(moveWords).join(' oder ')}{r.openingId ? ` (${openingById(r.openingId)?.name})` : ''}.</p>
            </Note>
          )}
        </>
      )}
      {r && (
        <>
          <EvalChart wins={g.evals.map((e) => winPercent(scoreOf(e)))} ply={ply} onSelect={go} moments={r.moments.map((m) => ({ ply: m.ply, bad: m.cls === 'blunder', label: CLASS_INFO[m.cls].mark }))} />
          {(worst || top >= 0) && (
            <Panel title="Das Wichtigste">
              <div className="grid grid-cols-1 gap-2">
                {worst && <Button className="!justify-start text-left" onClick={() => go(worst.ply + 1)}><ClassBadge c={worst.cls} /><span>Teuerster Fehler: {moveWords(moves[worst.ply]!)}</span></Button>}
                {top >= 0 && <Button className="!justify-start text-left" onClick={() => go(top + 1)}><ClassBadge c={r.classes[top]!} /><span>Bester Moment: {moveWords(moves[top]!)}</span></Button>}
              </div>
            </Panel>
          )}
          <Panel title="Alle Züge nach Art" aside="Zum Springen antippen">
            <table className="w-full">
              <thead>
                <tr className="text-sm text-muted">
                  <th className="text-left font-normal"><span className="sr-only">Art</span></th>
                  <th className="w-20 pb-1 font-semibold">Du</th>
                  <th className="w-20 pb-1 font-semibold">Gegner</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-t border-line">
                  <th className="py-2 text-left font-semibold">Genauigkeit</th>
                  <td className="text-center text-xl font-bold tabular-nums">{pct(r.accuracy)}</td>
                  <td className="text-center text-xl font-bold tabular-nums">{pct(r.opponentAccuracy)}</td>
                </tr>
                {CLASS_ORDER.map((c) => {
                  const n = [true, false].map((mine) => r.classes.filter((x, i) => x === c && (moves[i]!.color === me) === mine).length)
                  if (!n[0] && !n[1]) return null
                  return (
                    <tr key={c} className="border-t border-line">
                      <th className="text-left font-semibold"><span className="flex items-center gap-2 py-1"><ClassBadge c={c} />{CLASS_INFO[c].name}</span></th>
                      {n.map((k, j) => (
                        <td key={j} className="p-0.5 text-center">
                          {k ? <button className="min-h-10 w-full rounded-lg font-bold tabular-nums text-accent underline hover:bg-accent-soft" aria-label={`${CLASS_INFO[c].name}, ${j ? 'Gegner' : 'du'}: ${k}. Zum Zug springen`} onClick={() => jumpTo(c, j === 0)}>{k}</button> : <span className="text-muted">0</span>}
                        </td>
                      ))}
                    </tr>
                  )
                })}
              </tbody>
            </table>
            <details className="mt-2 text-sm">
              <summary className="cursor-pointer py-2 font-semibold text-accent">Was bedeutet das?</summary>
              <ul className="space-y-1">{CLASS_ORDER.filter((c) => r.classes.includes(c)).map((c) => <li key={c}><b>{CLASS_INFO[c].name}:</b> {CLASS_INFO[c].what}</li>)}</ul>
              <p className="mt-2 text-muted">Die Genauigkeit ist an echte Chess.com-Partien angepasst. Die genaue Formel hält Chess.com geheim, deshalb kann der Wert dort um einige Punkte abweichen.{r.lichess?.mine !== null && r.lichess ? ` Lichess würde etwa ${pct(r.lichess.mine)} (Gegner ${pct(r.lichess.opponent)}) anzeigen.` : ''}</p>
            </details>
            {r.leftBookAt !== null && <p className="mt-3 text-sm">Gelernte Eröffnung verlassen in <button className="font-semibold text-accent underline" onClick={() => go(r.leftBookAt! + 1)}>Zug {moves[r.leftBookAt]!.before.split(' ')[5]}</button>.</p>}
          </Panel>
          {r.moments.length > 0 && <LinkButton variant="primary" to={`/partien/fehler?partie=${encodeURIComponent(g.id)}`}>{r.moments.length === 1 ? 'Den Fehler' : 'Die Fehler'} selbst verbessern</LinkButton>}
        </>
      )}
      {g.state === 'running' && <AnalysisStatus />}
      {g.state === 'pending' && <Button variant="primary" onClick={() => void queueGames([g.id])}>Partie analysieren</Button>}
      <MoveList moves={moves} ply={ply} onSelect={go} classes={r?.classes} />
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
