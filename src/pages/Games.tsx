import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Button, inputCls, LinkButton, Loading, Note, Page, Panel, Segmented, Toggle, type Tone } from '../components/ui'
import { queueGames, runQueue } from '../lib/analysis'
import { db, type GameRow } from '../lib/db'
import { importChesscom, importLichess, importPgnText, type ImportResult } from '../lib/import'
import { saveSettings, useSettings } from '../lib/settings'
import { dueCards } from '../lib/srs'
import { formatDate } from '../lib/time'

export const outcomeOf = (g: Pick<GameRow, 'result' | 'myColor'>) => (g.result === '*' ? 'offen' : g.result === '1/2-1/2' ? 'Remis' : (g.result === '1-0') === (g.myColor === 'w') ? 'Sieg' : 'Niederlage')
const MARK = { Sieg: ['✓', 'text-good'], Niederlage: ['✕', 'text-bad'], Remis: ['=', 'text-muted'], offen: ['–', 'text-muted'] } as const

type Src = 'lichess' | 'chesscom' | 'pgn'

function ImportPanel() {
  const s = useSettings()
  const [src, setSrc] = useState<Src>('lichess')
  const [user, setUser] = useState<string | null>(null)
  const [count, setCount] = useState(20)
  const [pgn, setPgn] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: Tone; title: string; text?: string } | null>(null)
  const file = useRef<HTMLInputElement>(null)
  if (!s) return null
  const saved = src === 'lichess' ? s.lichessUser : src === 'chesscom' ? s.chesscomUser : s.lichessUser || s.chesscomUser
  const name = (user ?? saved).trim()

  const run = async (job: () => Promise<ImportResult>) => {
    setBusy(true)
    setMsg(null)
    try {
      const r = await job()
      setMsg({
        tone: r.added ? 'good' : 'info',
        title: r.added ? `${r.added} neue ${r.added === 1 ? 'Partie' : 'Partien'} geladen` : 'Keine neuen Partien',
        text: [r.known && `${r.known} waren schon da.`, r.skipped && `${r.skipped} wurden übersprungen (zu kurz, andere Regeln oder nicht lesbar).`].filter(Boolean).join(' ') || undefined,
      })
      void runQueue()
    } catch (e) {
      setMsg({ tone: 'bad', title: 'Laden fehlgeschlagen', text: (e as Error).message })
    }
    setBusy(false)
  }
  const load = () => {
    if (src === 'pgn') return run(() => importPgnText(pgn, name, s.autoAnalyse))
    void saveSettings(src === 'lichess' ? { lichessUser: name } : { chesscomUser: name })
    return run(() => (src === 'lichess' ? importLichess : importChesscom)(name, count, s.autoAnalyse))
  }
  return (
    <Panel title="Partien laden">
      <div className="space-y-3">
        <Segmented<Src> label="Quelle" value={src} onChange={(v) => { setSrc(v); setUser(null); setMsg(null) }} options={[{ value: 'lichess', label: 'Lichess' }, { value: 'chesscom', label: 'Chess.com' }, { value: 'pgn', label: 'PGN' }]} />
        <label className="block">
          <span className="font-semibold">{src === 'pgn' ? 'Dein Name in der Partie' : 'Benutzername'}</span>
          <input className={inputCls} value={user ?? saved} onChange={(e) => setUser(e.target.value)} autoCapitalize="none" autoCorrect="off" spellCheck={false} />
        </label>
        {src === 'pgn' ? (
          <>
            <textarea aria-label="PGN-Text" className={inputCls} rows={4} value={pgn} onChange={(e) => setPgn(e.target.value)} placeholder="PGN hier einfügen" />
            <p className="text-sm text-muted">Steht dein Name nicht in der Partie, gilt Weiß als deine Seite. Das kannst du in der Partie ändern.</p>
            <input ref={file} type="file" accept=".pgn,.txt,text/plain" className="hidden" aria-label="PGN-Datei" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const t = await f.text(); await run(() => importPgnText(t, name, s.autoAnalyse)) } }} />
          </>
        ) : (
          <Segmented label="Anzahl" value={count} onChange={setCount} options={[10, 20, 50].map((v) => ({ value: v, label: `${v} Partien` }))} />
        )}
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy || (src === 'pgn' ? !pgn.trim() : !name)} onClick={() => void load()}>{busy ? 'Lädt …' : 'Laden'}</Button>
          {src === 'pgn' && <Button disabled={busy} onClick={() => file.current?.click()}>PGN-Datei wählen</Button>}
        </div>
        <Toggle label="Gleich analysieren" checked={s.autoAnalyse} onChange={(autoAnalyse) => void saveSettings({ autoAnalyse })} />
        {msg && <Note tone={msg.tone} title={msg.title}>{msg.text && <p>{msg.text}</p>}</Note>}
      </div>
    </Panel>
  )
}

export default function Games() {
  const [limit, setLimit] = useState(20)
  const data = useLiveQuery(async () => ({
    games: await db.games.orderBy('at').reverse().limit(limit).toArray(),
    total: await db.games.count(),
    pending: await db.games.where('state').equals('pending').primaryKeys(),
    due: (await dueCards(['mistake'])).length,
    cards: await db.cards.where('kind').equals('mistake').count(),
  }), [limit])
  if (!data) return <Loading />
  return (
    <Page title="Partien">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <AnalysisStatus />
          <Panel title="Aus eigenen Fehlern lernen">
            {data.cards === 0 ? (
              <p className="text-muted">Sobald eine deiner Partien analysiert ist, werden deine Fehler hier zu Übungen.</p>
            ) : (
              <>
                <p className="mb-3 text-muted">{data.due ? `${data.due} ${data.due === 1 ? 'Stellung ist' : 'Stellungen sind'} heute dran.` : 'Heute ist nichts fällig. Du kannst trotzdem üben.'}</p>
                <LinkButton to="/partien/fehler" variant={data.due ? 'primary' : 'secondary'}>Fehler üben</LinkButton>
              </>
            )}
          </Panel>
          <Panel title="Spielen und ausprobieren">
            <div className="grid grid-cols-1 gap-2">
              <LinkButton to="/partien/computer">Gegen den Computer spielen</LinkButton>
              <LinkButton to="/endspiele">Endspiele üben</LinkButton>
              <LinkButton to="/analyse">Analysebrett</LinkButton>
            </div>
          </Panel>
          <ImportPanel />
        </div>
        <Panel title="Deine Partien" aside={data.total ? `${data.total} gespeichert` : undefined}>
          {data.games.length === 0 && <p className="text-muted">Noch keine Partien. Lade welche von Lichess oder Chess.com, oder spiele gegen den Computer.</p>}
          {data.pending.length > 0 && <Button className="mb-3" onClick={() => void queueGames(data.pending as string[])}>{data.pending.length} {data.pending.length === 1 ? 'Partie' : 'Partien'} analysieren</Button>}
          <ul className="divide-y divide-line">
            {data.games.map((g) => {
              const o = outcomeOf(g)
              return (
                <li key={g.id}>
                  <Link to={`/partien/${encodeURIComponent(g.id)}`} className="flex min-h-16 items-center gap-3 rounded-xl px-1 py-2 hover:bg-accent-soft">
                    <span aria-hidden className={`w-6 text-center text-lg font-bold ${MARK[o][1]}`}>{MARK[o][0]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{g.myColor === 'w' ? '○' : '●'} gegen {g.myColor === 'w' ? g.black : g.white}</span>
                      <span className="block truncate text-sm text-muted">{o}, {formatDate(g.at)}{g.openingName ? `, ${g.openingName}` : ''}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm text-muted">
                      {g.report ? <><b className="text-ink tabular-nums">{Math.round(g.report.accuracy)} %</b><br />{g.report.blunders} Patzer</> : g.state === 'running' ? `${Math.round((g.evals.length / (g.moves.length + 1)) * 100)} %` : 'offen'}
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          {data.total > limit && <Button className="mt-3" onClick={() => setLimit(limit + 30)}>Mehr anzeigen</Button>}
        </Panel>
      </div>
    </Page>
  )
}
