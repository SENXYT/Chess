import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Board } from '../components/Board'
import { EvalBar } from '../components/EvalBar'
import { Explorer } from '../components/Explorer'
import { useLinePlayer } from '../components/LinePlayer'
import { MoveList } from '../components/Moves'
import { useEngineLines } from '../components/useEngineLines'
import { useKeys } from '../components/useKeys'
import { BackLink, BoardLayout, Button, inputCls, LinkButton, Note, Panel } from '../components/ui'
import { Chess, endState, legalPosition, START_FEN, tryMove, turnOf, type Color, type Move } from '../lib/chess'
import { explainGood } from '../lib/explain'
import { moveWords } from '../lib/words'
import { describeScore, forColor, formatScore } from '../lib/eval'

export default function AnalysisBoard() {
  const [params] = useSearchParams()
  const [start, setStart] = useState(() => {
    const f = params.get('fen')
    return f && legalPosition(f) ? f : START_FEN
  })
  const [moves, setMoves] = useState<Move[]>([])
  const [ply, setPly] = useState(0)
  const [orientation, setOrientation] = useState<Color>(params.get('seite') === 'b' ? 'b' : 'w')
  const [showEngine, setShowEngine] = useState(true)
  const [input, setInput] = useState('')
  const [inputError, setInputError] = useState('')
  const fen = ply === 0 ? start : moves[ply - 1]!.after
  const end = useMemo(() => endState(new Chess(fen)), [fen])
  const { result, score, error } = useEngineLines(showEngine && !end.over ? fen : null, { multipv: 3 })
  const last = ply > 0 ? moves[ply - 1]! : null

  const player = useLinePlayer(orientation, fen)
  const go = (n: number) => setPly(Math.max(0, Math.min(moves.length, n)))
  useKeys({ ArrowLeft: () => go(ply - 1), ArrowRight: () => go(ply + 1), Home: () => go(0), End: () => go(moves.length), f: () => setOrientation((o) => (o === 'w' ? 'b' : 'w')) })

  const push = (m: Move) => {
    setMoves([...moves.slice(0, ply), m])
    setPly(ply + 1)
  }
  const load = () => {
    const text = input.trim()
    try {
      if (!text) return
      if (/^([1-8pnbrqkPNBRQK]+\/){7}/.test(text)) {
        if (!legalPosition(text)) throw new Error('unmöglich')
        const c = new Chess(text)
        setStart(c.fen())
        setMoves([])
        setPly(0)
      } else {
        const c = new Chess()
        c.loadPgn(text)
        const h = c.history({ verbose: true })
        setStart(h[0]?.before ?? START_FEN)
        setMoves(h)
        setPly(0)
      }
      setInputError('')
      setInput('')
    } catch {
      setInputError('Das konnte ich nicht lesen, oder die Stellung ist nicht möglich. Füge eine Stellung (FEN) oder eine Partie (PGN) ein.')
    }
  }

  return (
    <BoardLayout
      top={
        <>
          <BackLink to={params.get('partie') ? `/partien/${encodeURIComponent(params.get('partie')!)}/durchgehen?zug=${Number(params.get('zug')) || 0}` : '/spielen'} />
          <h1 className="flex-1 text-lg font-bold">Analysebrett</h1>
          <Button variant="ghost" onClick={() => setOrientation(orientation === 'w' ? 'b' : 'w')}>Drehen</Button>
        </>
      }
      board={
        <Board
          fen={fen}
          orientation={orientation}
          movable={end.over ? null : turnOf(fen)}
          lastMove={last ? [last.from, last.to] : null}
          onMove={push}
          arrows={showEngine ? (result?.lines ?? []).map((l, i) => ({ from: l.pv[0]!.slice(0, 2), to: l.pv[0]!.slice(2, 4), color: i ? 'blue' as const : 'green' as const, label: String(i + 1) })) : []}
          {...player.board}
        />
      }
    >
      {showEngine && !end.over && <EvalBar score={score} />}
      {end.over && <Note tone="info" title={`Partie zu Ende: ${end.reason}`} />}
      {error && <Note tone="warn" title="Stockfish konnte nicht starten">Lade die Seite einmal neu, während du online bist.</Note>}
      <div className="grid grid-cols-4 gap-2">
        <Button aria-label="Zum Anfang" disabled={ply === 0} onClick={() => go(0)}>⏮</Button>
        <Button aria-label="Zug zurück" disabled={ply === 0} onClick={() => go(ply - 1)}>◀</Button>
        <Button aria-label="Zug vor" disabled={ply === moves.length} onClick={() => go(ply + 1)}>▶</Button>
        <Button aria-label="Zum Ende" disabled={ply === moves.length} onClick={() => go(moves.length)}>⏭</Button>
      </div>
      {player.panel}
      {showEngine && !end.over && !player.active && (
        <Panel title="Beste Züge" aside={score ? describeScore(score) : 'Rechnet …'}>
          <ol className="space-y-2">
            {(result?.lines ?? []).map((l, i) => (
              <li key={i} className="flex items-start gap-2">
                <span className="w-5 shrink-0 font-bold tabular-nums">{i + 1}.</span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{moveWords(tryMove(fen, l.pv[0]!)!)} <span className="whitespace-nowrap text-sm font-normal text-muted tabular-nums">({formatScore(forColor(l, turnOf(fen)))})</span></p>
                  {explainGood(fen, l.pv, l, orientation).slice(0, 1).map((t) => <p key={t} className="text-sm text-muted">{t}</p>)}
                </div>
                <Button className="shrink-0 !px-3" aria-label={`Zug ${i + 1} vorspielen`} onClick={() => player.start({ title: 'So könnte es weitergehen', fen, moves: l.pv })}>▶</Button>
              </li>
            ))}
          </ol>
        </Panel>
      )}
      <Explorer fen={fen} onPlay={(san) => { const m = tryMove(fen, san); if (m) push(m) }} />
      {moves.length > 0 && (
        <MoveList moves={moves} ply={ply} onSelect={go} />
      )}
      <div className="flex flex-wrap gap-2">
        <Button onClick={() => setShowEngine(!showEngine)}>{showEngine ? 'Stockfish aus' : 'Stockfish an'}</Button>
        <Button onClick={() => { setStart(START_FEN); setMoves([]); setPly(0) }}>Grundstellung</Button>
        <LinkButton to={`/partien/computer?fen=${encodeURIComponent(fen)}`}>Ab hier gegen den Computer</LinkButton>
      </div>
      <details className="border-t border-line py-4">
        <summary className="cursor-pointer font-semibold">Stellung oder Partie einfügen</summary>
        <textarea aria-label="FEN oder PGN" value={input} onChange={(e) => setInput(e.target.value)} rows={3} className={`${inputCls} mt-3`} placeholder="FEN oder PGN" />
        {inputError && <p className="mt-1 text-bad">✕ {inputError}</p>}
        <Button className="mt-2" onClick={load}>Laden</Button>
      </details>
    </BoardLayout>
  )
}
