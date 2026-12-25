import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CoachButton, useCoach } from '../components/Coach'
import { ComputerGame } from '../components/ComputerGame'
import { Button, inputCls, LinkButton, Loading, Note, Page, Panel, Segmented, Toggle } from '../components/ui'
import { OPENINGS } from '../data/openings'
import { LEVELS, levelName } from '../lib/bot'
import { legalPosition, START_FEN, turnOf, type Color } from '../lib/chess'
import { coachById } from '../lib/coach'
import { loadCurrent, saveCurrent, type CurrentGame } from '../lib/games-store'
import { parseMoves } from '../lib/repertoire'
import { saveSettings, useSettings } from '../lib/settings'

/** Gemeinsame Anfangszüge einer Eröffnung (bis zur ersten Verzweigung, höchstens so weit wie im Kurznamen). */
const OPENING_START: Record<string, string> = {
  schottisch: 'e4 e5 Nf3 Nc6 d4', london: 'd4 d5 Bf4', 'caro-kann': 'e4 c6 d4 d5', damengambit_abgelehnt: 'd4 d5 c4 e6', italienisch: 'e4 e5 Nf3 Nc6 Bc4',
  koenigsindisch: 'd4 Nf6 c4 g6 Nc3 Bg7', spanisch: 'e4 e5 Nf3 Nc6 Bb5', damengambit: 'd4 d5 c4', sizilianisch: 'e4 c5 Nf3 d6', franzoesisch: 'e4 e6 d4 d5', offen: 'e4 e5', slawisch: 'd4 d5 c4 c6',
}

export default function Computer() {
  const [params] = useSearchParams()
  const s = useSettings()
  const saved = useLiveQuery(loadCurrent, [])
  const fenParam = params.get('fen')
  const [from, setFrom] = useState<string>(fenParam && fenParam !== START_FEN ? 'fen' : 'start')
  const [fen, setFen] = useState(fenParam ?? '')
  const [color, setColor] = useState<Color | 'z'>('z')
  const [game, setGame] = useState<CurrentGame | null>(null)
  const coach = useCoach()
  const [error, setError] = useState('')
  useEffect(() => setError(''), [fen, from])
  if (!s || saved === undefined) return <Loading />

  if (game) return <ComputerGame key={game.startedAt} game={game} onExit={() => setGame(null)} after={<Button onClick={() => setGame(null)}>Neue Partie</Button>} />

  const start = () => {
    let startFen = START_FEN
    let moves: string[] = []
    let mine: Color = color === 'z' ? (Math.random() < 0.5 ? 'w' : 'b') : color
    if (from === 'fen') {
      if (!legalPosition(fen.trim())) return setError('Diese Stellung ist nicht möglich. Prüfe die FEN.')
      startFen = fen.trim()
      if (color === 'z') mine = turnOf(startFen)
    } else if (from !== 'start') {
      moves = parseMoves(OPENING_START[from]!).map((m) => m.san)
      if (color === 'z') mine = OPENINGS.find((o) => o.id === from)!.color
    }
    const g: CurrentGame = { startFen, moves, myColor: mine, level: s.botLevel, coach: s.coach, talk: !!coach && s.playWith === 'coach', startedAt: Date.now() }
    void saveCurrent(g)
    setGame(g)
  }
  return (
    <Page title={coach ? 'Gegen deinen Coach' : 'Gegen den Computer'} back="/partien">
      <div className="grid max-w-3xl grid-cols-1 gap-4">
        {saved && (
          <Panel title="Angefangene Partie">
            <p className="mb-3 text-muted">Gegen {saved.talk && coach ? coachById(coach).name : 'den Computer'} ({levelName(saved.level)}), {Math.ceil(saved.moves.length / 2)} Züge gespielt.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => setGame(saved)}>Weiterspielen</Button>
              <Button onClick={() => void saveCurrent(null)}>Verwerfen</Button>
            </div>
          </Panel>
        )}
        {coach && (
          <Panel title="Gegen wen spielst du?">
            <Segmented label="Gegner" value={s.playWith} onChange={(playWith) => void saveSettings({ playWith })} options={[{ value: 'coach', label: coachById(coach).name }, { value: 'computer', label: 'Stiller Computer' }]} />
            <div className="mt-3 flex items-center gap-3">
              {s.playWith === 'coach' && <CoachButton id={coach} className="h-16 w-16" />}
              <p className="text-muted">{s.playWith === 'coach' ? `${coachById(coach).name} spielt gegen dich, sagt zu jedem Zug etwas, warnt vor Drohungen und gibt Tipps. Antippen wechselt den Coach.` : 'Der Computer spielt, ohne etwas zu sagen.'}</p>
            </div>
          </Panel>
        )}
        <Panel title="Stärke">
          <div role="radiogroup" aria-label="Stärke" className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {LEVELS.map((l) => (
              <button key={l.elo} role="radio" aria-checked={s.botLevel === l.elo} onClick={() => void saveSettings({ botLevel: l.elo })} className={`flex min-h-14 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left ${s.botLevel === l.elo ? 'border-accent bg-accent-soft' : 'border-line hover:border-accent'}`}>
                <span><b>{s.botLevel === l.elo ? '✓ ' : ''}{l.name}</b><br /><span className="text-sm text-muted">{l.note}</span></span>
                <span className="tabular-nums text-muted">{l.elo >= 3000 ? 'max.' : `~${l.elo}`}</span>
              </button>
            ))}
          </div>
          <p className="mt-2 text-sm text-muted">Die Zahlen sind Schätzwerte, keine geprüften Wertungen.</p>
        </Panel>
        <Panel title="Partie">
          <div className="space-y-4">
            <Segmented<Color | 'z'> label="Deine Farbe" value={color} onChange={setColor} options={[{ value: 'z', label: from === 'start' ? 'Zufall' : 'Passend' }, { value: 'w', label: '○ Weiß' }, { value: 'b', label: '● Schwarz' }]} />
            <label className="block">
              <span className="font-semibold">Beginn</span>
              <select className={inputCls} value={from} onChange={(e) => setFrom(e.target.value)}>
                <option value="start">Grundstellung</option>
                {OPENINGS.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                <option value="fen">Beliebige Stellung (FEN)</option>
              </select>
            </label>
            {from === 'fen' && (
              <div>
                <input aria-label="FEN" className={inputCls} value={fen} onChange={(e) => setFen(e.target.value)} placeholder="FEN einfügen" />
                <p className="mt-1 text-sm text-muted">Du kannst die Stellung auch auf dem Analysebrett aufbauen und dort „Ab hier gegen den Computer“ wählen.</p>
              </div>
            )}
            {error && <Note tone="bad" title={error} />}
            <Toggle label="Vor Patzern warnen" hint="Dein Coach hält dich auf, bevor du einen groben Patzer spielst." checked={s.coach} onChange={(coach) => void saveSettings({ coach })} />
            <Button variant="primary" className="w-full" onClick={start}>Partie starten</Button>
          </div>
        </Panel>
        <LinkButton to="/endspiele" variant="ghost">Lieber ein Endspiel üben</LinkButton>
      </div>
    </Page>
  )
}
