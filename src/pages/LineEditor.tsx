import { useEffect, useState } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { Board } from '../components/Board'
import { EvalBar } from '../components/EvalBar'
import { useEngineLines } from '../components/useEngineLines'
import { MoveIcon } from '../components/Moves'
import { useKeys } from '../components/useKeys'
import { BackLink, BoardLayout, Button, inputCls, Loading } from '../components/ui'
import { openingById } from '../data/openings'
import { START_FEN, tryMove, turnOf } from '../lib/chess'
import { describeScore } from '../lib/eval'
import { db } from '../lib/db'
import { useRepertoire } from '../lib/openings-store'
import { moveWords } from '../lib/words'
import { buildSteps, cardId, openingLines } from '../lib/repertoire'
import { ensureCard } from '../lib/srs'

export default function LineEditor() {
  const { id, line } = useParams()
  const nav = useNavigate()
  const rep = useRepertoire()
  const def = openingById(id ?? '')
  const [moves, setMoves] = useState<{ san: string; why?: string }[] | null>(null)
  const [ply, setPly] = useState(0)
  const [name, setName] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const existing = rep?.byId.get(id ?? '')?.find((l) => l.line.id === line)?.line
  const builtin = def?.lines.some((l) => l.id === line) ?? false
  useEffect(() => {
    if (!rep || moves) return
    setMoves(existing ? existing.steps.map((s) => ({ san: s.san, why: s.why })) : [])
    setName(existing?.name ?? '')
    setPly(existing?.steps.length ?? 0)
  }, [rep])
  const steps = moves && def ? buildSteps(moves, def.color) : []
  const cur = ply > 0 ? steps[ply - 1] : undefined
  const fen = cur?.fenAfter ?? START_FEN
  const { score } = useEngineLines(moves ? fen : null, { nodes: 250_000 })
  useKeys({ ArrowLeft: () => setPly(Math.max(0, ply - 1)), ArrowRight: () => setPly(Math.min(steps.length, ply + 1)) })
  if (!def) return <Navigate to="/eroeffnungen" replace />
  if (!rep || !moves) return <Loading />
  const back = () => nav(`/eroeffnungen/${def.id}`)

  const save = async () => {
    setSaving(true) // sonst legt ein Doppeltipp zwei an
    const trimmed = moves.map((m) => ({ san: m.san, ...(m.why?.trim() ? { why: m.why.trim() } : {}) }))
    const rowId = existing ? existing.id : `eigene-${Date.now()}`
    await db.userLines.put({ id: rowId, openingId: def.id, color: def.color, name: name.trim() || 'Eigene Variante', moves: trimmed, createdAt: Date.now(), override: builtin && !!existing })
    // Schon gelernt und jetzt geändert: Die neuen eigenen Züge kommen beim nächsten Abfragen dran.
    if (existing && (await db.lineStates.get(existing.id))?.learnedAt)
      for (const s of steps) if (s.mine) await ensureCard(cardId(def.color, s.key, s.san), 'opening', { opening: { color: def.color, openingId: def.id, key: s.key, san: s.san } })
    back()
  }
  const remove = async () => {
    if (!existing) return back()
    if (builtin) await db.userLines.put({ id: existing.id, openingId: def.id, color: def.color, name: existing.name, moves, createdAt: Date.now(), override: true, hidden: true })
    else await db.userLines.delete(existing.id)
    back()
  }
  const reset = async () => {
    await db.userLines.delete(existing!.id)
    const l = openingLines(def).find((x) => x.id === existing!.id)!
    setMoves(l.steps.map((s) => ({ san: s.san, why: s.why })))
    setName(l.name)
    setPly(l.steps.length)
  }

  return (
    <BoardLayout
      top={<><BackLink to={`/eroeffnungen/${def.id}`} /><h1 className="flex-1 text-lg font-bold">{existing ? 'Variante ändern' : 'Eigene Variante'}</h1></>}
      board={
        <Board
          fen={fen}
          orientation={def.color}
          movable={turnOf(fen)}
          lastMove={cur ? [cur.uci.slice(0, 2), cur.uci.slice(2, 4)] : null}
          onMove={(m) => {
            if (steps[ply]?.san === m.san) return setPly(ply + 1)
            setMoves([...moves.slice(0, ply), { san: m.san }])
            setPly(ply + 1)
          }}
        />
      }
    >
      <EvalBar score={score} />
      {score && <p className="-mt-2 text-sm text-muted">{describeScore(score)}</p>}
      <label className="block"><span className="font-semibold">Name</span><input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} placeholder="Zum Beispiel: Gegen den frühen Läufer auf g4" /></label>
      <div className="flex flex-wrap gap-1" aria-label="Züge der Variante">
        <button onClick={() => setPly(0)} aria-current={ply === 0} className={`min-h-9 rounded-lg px-2 ${ply === 0 ? 'bg-accent text-accent-ink' : 'hover:bg-accent-soft'}`}>Start</button>
        {steps.map((s, i) => (
          <button key={i} onClick={() => setPly(i + 1)} aria-current={i + 1 === ply} className={`min-h-9 rounded-lg px-2 ${i + 1 === ply ? 'bg-accent-soft ring-2 ring-accent' : 'hover:bg-accent-soft'} ${s.mine ? 'font-bold' : ''}`}>
            {i % 2 === 0 ? `${i / 2 + 1}. ` : ''}<MoveIcon m={tryMove(s.fenBefore, s.san)!} />
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">Spiele die Züge auf dem Brett. Ein anderer Zug ersetzt alles, was danach kam.</p>
      {cur && (
        <label className="block">
          <span className="font-semibold">Warum {moveWords(tryMove(cur.fenBefore, cur.san)!)}?</span>
          <textarea className={inputCls} rows={2} value={moves[ply - 1]!.why ?? ''} onChange={(e) => setMoves(moves.map((m, i) => (i === ply - 1 ? { ...m, why: e.target.value } : m)))} />
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={saving || !steps.some((s) => s.mine)} onClick={() => void save()}>Speichern</Button>
        <Button disabled={ply === 0} onClick={() => { setMoves(moves.slice(0, ply - 1)); setPly(ply - 1) }}>Ab hier löschen</Button>
        {builtin && existing?.custom && <Button onClick={() => void reset()}>Original wiederherstellen</Button>}
        {existing && (confirm ? <Button variant="danger" onClick={() => void remove()}>Wirklich entfernen</Button> : <Button variant="ghost" onClick={() => setConfirm(true)}>Variante entfernen</Button>)}
      </div>
    </BoardLayout>
  )
}
