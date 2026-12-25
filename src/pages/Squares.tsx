import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'
import { Task } from '../components/Task'
import { BoardLayout, Bar, Button, Note, Segmented } from '../components/ui'
import { SQUARES_ALL, START_FEN, type Color, type Square } from '../lib/chess'
import { logTime } from '../lib/days'
import { db } from '../lib/db'
import { shuffle } from '../lib/puzzles'
import { play } from '../lib/sound'

const COUNT = 20
interface Best { hits: number; ms: number }
const bestKey = (c: Color, coords: boolean) => `felder:${c}:${coords ? 'mit' : 'ohne'}`

/** Felder finden: Wer weiß, wo e5 ist, versteht jede Erklärung schneller. */
export default function Squares() {
  const nav = useNavigate()
  const [color, setColor] = useState<Color>('w')
  const [coords, setCoords] = useState(true)
  const [list, setList] = useState<Square[] | null>(null)
  const [i, setI] = useState(0)
  const [hits, setHits] = useState(0)
  const [wrong, setWrong] = useState<Square | null>(null)
  const [right, setRight] = useState<Square | null>(null)
  const [result, setResult] = useState<{ hits: number; ms: number; best: boolean } | null>(null)
  const t0 = useRef(0)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const start = () => {
    setList(shuffle(SQUARES_ALL).slice(0, COUNT))
    setI(0)
    setHits(0)
    setWrong(null)
    setRight(null)
    setResult(null)
    t0.current = performance.now()
  }
  const finish = async (h: number) => {
    const ms = Math.round(performance.now() - t0.current)
    void logTime(ms)
    const key = bestKey(color, coords)
    const old = (await db.kv.get(key))?.value as Best | undefined
    const best = !old || h > old.hits || (h === old.hits && ms < old.ms)
    if (best) await db.kv.put({ key, value: { hits: h, ms } })
    setResult({ hits: h, ms, best })
  }
  const target = list?.[i]
  const tap = (sq: Square) => {
    if (!target || right || result) return
    if (sq !== target) {
      play('bad')
      setWrong(sq)
      return
    }
    const h = hits + (wrong ? 0 : 1)
    play('move')
    setHits(h)
    setRight(sq)
    timer.current = setTimeout(() => {
      setRight(null)
      setWrong(null)
      if (i + 1 < COUNT) setI(i + 1)
      else void finish(h)
    }, 250)
  }
  const marks: Record<string, 'good' | 'bad' | 'hint'> = {}
  if (wrong && target) {
    marks[wrong] = 'bad'
    marks[target] = 'hint'
  }
  if (right) marks[right] = 'good'
  const running = list && !result
  return (
    <BoardLayout
      top={
        <>
          <Button variant="ghost" className="!px-2 text-xl" aria-label="Beenden" onClick={() => nav('/taktik')}>✕</Button>
          <div className="flex-1">
            <p className="text-sm font-semibold">Felder finden{running && <span className="float-right tabular-nums text-muted">{i + 1} / {COUNT}</span>}</p>
            <Bar label="Fortschritt" value={running ? i / COUNT : result ? 1 : 0} />
          </div>
        </>
      }
      task={running && target ? <Task title={<>Tippe auf das Feld <span className="text-4xl">{target}</span></>} /> : undefined}
      board={<Board fen={START_FEN} orientation={color} coords={coords} marks={marks} onSquare={running ? tap : undefined} />}
    >
      {running && target && (
        <>
          {wrong && !right && <Note tone="bad" title={`Das war ${wrong}`}><p>{target} ist gelb markiert. Der Buchstabe zählt von links nach rechts{color === 'b' ? ' rückwärts' : ''}, die Zahl {color === 'b' ? 'von oben nach unten' : 'von unten nach oben'}. Tippe es an.</p></Note>}
        </>
      )}
      {result && (
        <Note tone={result.hits >= 18 ? 'good' : 'info'} title={`${result.hits} von ${COUNT} auf Anhieb, ${Math.round(result.ms / 1000)} Sekunden`}>
          <p>{result.best ? 'Das ist dein bestes Ergebnis.' : 'Dein bestes Ergebnis bleibt bestehen.'}{coords && result.hits >= 18 ? ' Versuch es jetzt ohne die Beschriftung am Rand.' : ''}</p>
        </Note>
      )}
      {!running && (
        <>
          {!result && <p className="text-muted">Jedes Feld hat einen Buchstaben und eine Zahl. Wer sie schnell findet, versteht Erklärungen und andere Spieler besser. {COUNT} Felder, etwa eine Minute.</p>}
          <Segmented label="Seite" value={color} onChange={(c) => { setColor(c); setResult(null); setList(null) }} options={[{ value: 'w', label: 'Weiß unten' }, { value: 'b', label: 'Schwarz unten' }]} />
          <Segmented label="Beschriftung" value={coords ? 'mit' : 'ohne'} onChange={(v) => { setCoords(v === 'mit'); setResult(null); setList(null) }} options={[{ value: 'mit', label: 'Mit Beschriftung' }, { value: 'ohne', label: 'Ohne' }]} />
          <Button variant="primary" onClick={start}>{result ? 'Noch einmal' : 'Los'}</Button>
          {result && <Button onClick={() => nav('/taktik')}>Fertig</Button>}
        </>
      )}
    </BoardLayout>
  )
}
