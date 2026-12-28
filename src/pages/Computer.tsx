import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { CoachButton, useCoach } from '../components/Coach'
import { CoachDialog } from '../components/CoachMenu'
import { ComputerGame } from '../components/ComputerGame'
import { Crop } from '../components/Crop'
import { BackLink, Button, Fold, inputCls, Loading, Note, Segmented, Toggle } from '../components/ui'
import { ANFANG } from '../data/bilder'
import { OPENINGS } from '../data/openings'
import { LEVELS, levelName } from '../lib/bot'
import { legalPosition, START_FEN, turnOf, type Color } from '../lib/chess'
import { coachById, outcomeText, resultOf } from '../lib/coach'
import { db } from '../lib/db'
import { loadCurrent, saveCurrent, type CurrentGame } from '../lib/games-store'
import { parseMoves } from '../lib/repertoire'
import { saveSettings, useSettings } from '../lib/settings'

/** Gemeinsame Anfangszüge einer Eröffnung (bis zur ersten Verzweigung, höchstens so weit wie im Kurznamen). */
const OPENING_START: Record<string, string> = {
  schottisch: 'e4 e5 Nf3 Nc6 d4', london: 'd4 d5 Bf4', 'caro-kann': 'e4 c6 d4 d5', damengambit_abgelehnt: 'd4 d5 c4 e6', italienisch: 'e4 e5 Nf3 Nc6 Bc4',
  koenigsindisch: 'd4 Nf6 c4 g6 Nc3 Bg7', spanisch: 'e4 e5 Nf3 Nc6 Bb5', damengambit: 'd4 d5 c4', sizilianisch: 'e4 c5 Nf3 d6', franzoesisch: 'e4 e6 d4 d5', offen: 'e4 e5', slawisch: 'd4 d5 c4 c6',
}

/** Einstellen und spielen. `/spielen` ist der Menüpunkt, `/partien/computer` das Spiel selbst (auch ab einer bestimmten Stellung). */
export default function Play() {
  const nav = useNavigate()
  const loc = useLocation()
  const menu = loc.pathname === '/spielen'
  /** Vom Menüpunkt aus gestartet: gleich weiterspielen, nicht noch einmal fragen */
  const goOn = !menu && !!(loc.state as { weiter?: boolean } | null)?.weiter
  const [params] = useSearchParams()
  const s = useSettings()
  const saved = useLiveQuery(loadCurrent, [])
  const last = useLiveQuery(async () => (await db.games.orderBy('at').last()) ?? null, [])
  const [choose, setChoose] = useState(false)
  const fenParam = params.get('fen')
  const [from, setFrom] = useState<string>(fenParam && fenParam !== START_FEN ? 'fen' : 'start')
  const [fen, setFen] = useState(fenParam ?? '')
  const [color, setColor] = useState<Color | 'z'>('z')
  const [game, setGame] = useState<CurrentGame | null>(null)
  const coach = useCoach()
  const [error, setError] = useState('')
  useEffect(() => setError(''), [fen, from])
  useEffect(() => { if (goOn && saved) setGame((g) => g ?? saved) }, [goOn, saved])
  if (!s || saved === undefined || last === undefined) return <Loading />

  const leave = () => nav('/spielen')
  if (game) return <ComputerGame key={game.startedAt} game={game} onExit={leave} after={<Button onClick={leave}>Neue Partie</Button>} />

  /** Das Spiel hat eine eigene Seite ohne Menü. */
  const open = async (g: CurrentGame) => {
    if (menu) nav('/partien/computer', { state: { weiter: true } })
    else setGame(g)
  }
  const start = async () => {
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
    await saveCurrent(g)
    await open(g)
  }
  const rival = coach && s.playWith === 'coach' ? coach : null
  const at = Math.max(0, LEVELS.findIndex((l) => l.elo === s.botLevel))
  const level = LEVELS[at]!
  const step = (d: number) => void saveSettings({ botLevel: LEVELS[Math.max(0, Math.min(LEVELS.length - 1, at + d))]!.elo })
  const stepper = 'flex h-11 w-11 items-center justify-center rounded-xl bg-sunken hover:bg-line disabled:opacity-40'
  const row = 'flex min-h-16 items-center justify-between gap-3 border-t border-line py-3'
  return (
    <div className="lg:mx-auto lg:grid lg:max-w-6xl lg:grid-cols-2 lg:gap-16 lg:px-16 lg:pt-10">
      <div>
        <div className="lg:hidden"><Crop picture={ANFANG} view={[2, 5]} cols={5} rows={3} /></div>
        <div className="hidden lg:block"><Crop picture={ANFANG} view={[2, 3]} cols={5} rows={5} className="rounded-xl" /></div>
      </div>
      <div className="mx-auto w-full max-w-md px-6 pb-8 pt-5 lg:mx-0 lg:max-w-none lg:px-0 lg:pt-0">
        <header className="flex items-center gap-1">
          {!menu && <BackLink to="/spielen" />}
          <h1 className="text-[2rem] font-bold leading-tight lg:text-[2.75rem]">Spielen</h1>
        </header>
        {saved && (
          <section className="mt-4 rounded-xl bg-sunken p-4">
            <h2 className="font-semibold">Angefangene Partie</h2>
            <p className="mb-3 text-muted">Gegen {saved.talk && coach ? coachById(coach).name : 'den Computer'} ({levelName(saved.level)}), {Math.ceil(saved.moves.length / 2)} {Math.ceil(saved.moves.length / 2) === 1 ? 'Zug' : 'Züge'} gespielt.</p>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => void open(saved)}>Weiterspielen</Button>
              <Button variant="ghost" onClick={() => void saveCurrent(null)}>Verwerfen</Button>
            </div>
          </section>
        )}
        <div className="mt-4 flex items-center gap-3.5">
          {rival ? <CoachButton id={rival} className="h-14 w-14" /> : <span aria-hidden className="cg-wrap piece-inline flex! h-14! w-14! shrink-0 items-center justify-center rounded-full bg-bd p-2"><piece className="king black" /></span>}
          <p className="min-w-0 flex-1 leading-snug"><b className="block font-semibold">{rival ? coachById(rival).name : 'Computer'}</b><span className="text-[0.9375rem] text-muted">{rival ? 'Erklärt dir jeden Zug' : 'Spielt, ohne etwas zu sagen'}</span></p>
          <Button variant="ghost" className="-mr-3 px-3!" onClick={() => setChoose(true)}>Ändern</Button>
        </div>
        {choose && <CoachDialog onClose={() => setChoose(false)} />}
        <div role="group" aria-label="Stärke" className="mt-4 flex items-center gap-2">
          <span className="flex-1">Stärke</span>
          <button type="button" aria-label="Schwächer" disabled={at === 0} onClick={() => step(-1)} className={stepper}><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 12h12" /></svg></button>
          <span aria-live="polite" className="w-38 text-center leading-tight"><b className="block font-semibold">{level.name}</b><span className="text-sm text-muted">{level.elo >= 3000 ? level.note : `etwa ${level.elo}`}</span></span>
          <button type="button" aria-label="Stärker" disabled={at === LEVELS.length - 1} onClick={() => step(1)} className={stepper}><svg viewBox="0 0 24 24" width="20" height="20" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden><path d="M6 12h12M12 6v12" /></svg></button>
        </div>
        <div className="mt-4"><Segmented<Color | 'z'> label="Deine Farbe" value={color} onChange={setColor} options={[{ value: 'w', label: 'Weiß' }, { value: 'z', label: from === 'start' ? 'Zufall' : 'Passend' }, { value: 'b', label: 'Schwarz' }]} /></div>
        {error && <div className="mt-4"><Note tone="bad" title={error} /></div>}
        <Button variant={saved ? 'secondary' : 'primary'} className="mt-4 min-h-14 w-full text-lg!" onClick={() => void start()}>Partie starten</Button>
        <div className="mt-6">
          <Fold title="Mehr einstellen" open={from === 'fen'}>
            <div className="space-y-4">
              {coach && <Segmented label="Gegner" value={s.playWith} onChange={(playWith) => void saveSettings({ playWith })} options={[{ value: 'coach', label: coachById(coach).name }, { value: 'computer', label: 'Stiller Computer' }]} />}
              <label className="block">
                <span className="font-semibold">Beginn</span>
                <select className={`${inputCls} mt-1`} value={from} onChange={(e) => setFrom(e.target.value)}>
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
              <Toggle label="Vor Patzern warnen" hint="Hält dich auf, bevor du einen groben Patzer spielst." checked={s.coach} onChange={(coach) => void saveSettings({ coach })} />
              <p className="text-sm text-muted">Die Zahlen zur Stärke sind Schätzwerte, keine geprüften Wertungen.</p>
            </div>
          </Fold>
          {last && (
            <Link to={`/partien/${encodeURIComponent(last.id)}`} className={`${row} hover:bg-sunken`}>
              <span className="min-w-0"><b className="block font-semibold">Letzte Partie: {outcomeText(resultOf(last), last.myColor)}</b><span className="block truncate text-[0.9375rem] text-muted">{last.reviewedAt ? 'Schon durchgegangen' : 'Noch nicht durchgegangen'}</span></span>
              <span className="shrink-0 font-semibold text-accent">Ansehen</span>
            </Link>
          )}
          <Link to="/partien" className={`${row} font-semibold hover:bg-sunken`}>Deine Partien<Chevron /></Link>
          <Link to="/analyse" className={`${row} border-b font-semibold hover:bg-sunken`}>Analysebrett<Chevron /></Link>
        </div>
      </div>
    </div>
  )
}

const Chevron = () => <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-muted"><path d="M9 5l7 7-7 7" /></svg>
