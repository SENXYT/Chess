import { useLiveQuery } from 'dexie-react-hooks'
import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { useCoach } from '../components/Coach'
import { Button, inputCls, LinkButton, Loading, Note, Page, Panel, Segmented, Toggle, type Tone } from '../components/ui'
import { queueGames, runQueue } from '../lib/analysis'
import { coachById } from '../lib/coach'
import { db, type GameRow, type SrsCard } from '../lib/db'
import { importChesscom, importLichess, importPgnText, type ImportResult } from '../lib/import'
import { saveSettings, useSettings } from '../lib/settings'
import { dueCards, mistakeGroups } from '../lib/srs'
import { deleteGames, forgetDeleted } from '../lib/sync'
import { formatDate } from '../lib/time'

export const outcomeOf = (g: Pick<GameRow, 'result' | 'myColor'>) => (g.result === '*' ? 'offen' : g.result === '1/2-1/2' ? 'Remis' : (g.result === '1-0') === (g.myColor === 'w') ? 'Sieg' : 'Niederlage')
const MARK = { Sieg: ['✓', 'text-good'], Niederlage: ['✕', 'text-bad'], Remis: ['=', 'text-muted'], offen: ['–', 'text-muted'] } as const

type Src = 'lichess' | 'chesscom' | 'pgn'

function ImportPanel({ main }: { main: boolean }) {
  const s = useSettings()
  const [src, setSrc] = useState<Src>('lichess')
  const [user, setUser] = useState<string | null>(null)
  const [count, setCount] = useState(20)
  const [pgn, setPgn] = useState('')
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<{ tone: Tone; title: string; text?: string; again?: () => void } | null>(null)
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
        text: [r.known && `${r.known} waren schon da.`, r.skipped && `${r.skipped} wurden übersprungen (zu kurz, andere Regeln oder nicht lesbar).`, r.deleted.length && `${r.deleted.length} hattest du gelöscht, die bleiben draußen.`].filter(Boolean).join(' ') || undefined,
        ...(r.deleted.length ? { again: () => void forgetDeleted(db, r.deleted).then(() => run(job)) } : {}),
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
          <Button variant={main ? 'primary' : 'secondary'} disabled={busy || (src === 'pgn' ? !pgn.trim() : !name)} onClick={() => void load()}>{busy ? 'Lädt …' : 'Laden'}</Button>
          {src === 'pgn' && <Button disabled={busy} onClick={() => file.current?.click()}>PGN-Datei wählen</Button>}
        </div>
        <Toggle label="Gleich analysieren" checked={s.autoAnalyse} onChange={(autoAnalyse) => void saveSettings({ autoAnalyse })} />
        {msg && <Note tone={msg.tone} title={msg.title}>{msg.text && <p>{msg.text}</p>}{msg.again && <Button className="mt-1" onClick={msg.again}>Gelöschte doch laden</Button>}</Note>}
      </div>
    </Panel>
  )
}

const ROUNDS = [5, 10, 20, 0] as const

/** Eigene Fehler: selbst wählen, wie viele, und wegwerfen, was man nicht will. */
function OwnMistakes({ cards, due }: { cards: SrsCard[]; due: number }) {
  const s = useSettings()
  const [tidy, setTidy] = useState(false)
  const [ask, setAsk] = useState<{ ids: string[]; what: string } | null>(null)
  if (!s) return null
  if (!cards.length) return <p className="text-muted">Sobald eine deiner Partien analysiert ist, werden deine Fehler hier zu Übungen.</p>
  const g = mistakeGroups(cards, Date.now())
  /** Nur Mengen anbieten, die es auch gibt */
  const sizes = ROUNDS.filter((v) => v === 0 || v < due)
  const size = sizes.includes(s.mistakeRound) ? s.mistakeRound : 0
  const n = size || due
  return (
    <div className="space-y-3">
      {due > 0 ? (
        <>
          <p className="text-muted">{sizes.length > 1 ? 'Wie viele möchtest du üben? Die teuersten kommen zuerst.' : 'Finde diesmal den besseren Zug.'}</p>
          {sizes.length > 1 && <Segmented label="Fehler je Runde" value={size} onChange={(mistakeRound) => void saveSettings({ mistakeRound })} options={sizes.map((v) => ({ value: v, label: v ? String(v) : `Alle ${due}` }))} />}
          <LinkButton to="/partien/fehler" variant="primary" className="w-full">{n === 1 ? 'Eine Stellung üben' : `${n} Stellungen üben`}</LinkButton>
        </>
      ) : (
        <>
          <p className="text-muted">Für heute hast du alle geübt. Du kannst trotzdem weitermachen.</p>
          <LinkButton to="/partien/fehler">Noch ein paar üben</LinkButton>
        </>
      )}
      {!tidy ? (
        <p className="text-sm text-muted">{cards.length} gespeichert · <button className="min-h-8 font-semibold text-accent underline" onClick={() => setTidy(true)}>Übungen löschen</button></p>
      ) : ask ? (
        <div className="space-y-2">
          <Note tone="warn" title={ask.ids.length === 1 ? 'Eine Übung löschen?' : `${ask.ids.length} Übungen löschen?`}>{ask.what} Deine Partien und ihre Analyse bleiben.</Note>
          <div className="flex gap-2">
            <Button variant="danger" onClick={() => void db.cards.bulkDelete(ask.ids).then(() => { setAsk(null); setTidy(false) })}>Löschen</Button>
            <Button onClick={() => setAsk(null)}>Abbrechen</Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2">
          {g.klein.length > 0 && <Button onClick={() => setAsk({ ids: g.klein, what: 'Weg kommen nur kleinere Fehler, die Patzer bleiben.' })}>Nur kleine Fehler ({g.klein.length})</Button>}
          {g.alt.length > 0 && <Button onClick={() => setAsk({ ids: g.alt, what: 'Weg kommt alles, was älter als 30 Tage ist.' })}>Älter als 30 Tage ({g.alt.length})</Button>}
          <Button onClick={() => setAsk({ ids: g.alle, what: 'Weg kommen alle Übungen aus deinen Partien.' })}>Alle ({g.alle.length})</Button>
          <Button variant="ghost" onClick={() => setTidy(false)}>Doch nicht</Button>
        </div>
      )}
    </div>
  )
}

const MONTH = 30 * 86_400_000

export default function Games() {
  const coach = useCoach()
  /** null = normale Liste, sonst die zum Löschen markierten Partien */
  const [picked, setPicked] = useState<Set<string> | null>(null)
  const [sure, setSure] = useState(false)
  const [gone, setGone] = useState(0)
  const pick = (ids: Iterable<string>) => { setSure(false); setPicked(new Set(ids)) }
  const toggle = (id: string) => { const next = new Set(picked); if (!next.delete(id)) next.add(id); pick(next) }
  const remove = async () => {
    const ids = [...picked!]
    await deleteGames(db, ids)
    setGone(ids.length)
    setPicked(null)
    setSure(false)
  }
  const [limit, setLimit] = useState(20)
  const data = useLiveQuery(async () => ({
    games: await db.games.orderBy('at').reverse().limit(limit).toArray(),
    total: await db.games.count(),
    pending: await db.games.where('state').equals('pending').primaryKeys(),
    due: (await dueCards(['mistake'])).length,
    cards: await db.cards.where('kind').equals('mistake').toArray(),
  }), [limit])
  if (!data) return <Loading />
  return (
    <Page title="Partien">
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <AnalysisStatus />
          <Panel title="Aus eigenen Fehlern lernen">
            <OwnMistakes cards={data.cards} due={data.due} />
          </Panel>
          <Panel title="Spielen und ausprobieren">
            <div className="grid grid-cols-1 gap-2">
              <LinkButton to="/partien/computer">{coach ? `Gegen ${coachById(coach).name} spielen` : 'Gegen den Computer spielen'}</LinkButton>
              <LinkButton to="/endspiele">Endspiele üben</LinkButton>
              <LinkButton to="/analyse">Analysebrett</LinkButton>
            </div>
          </Panel>
          <ImportPanel main={!data.due} />
        </div>
        <Panel title="Deine Partien" aside={data.total ? <>{data.total} gespeichert{!picked && <> · <button className="min-h-8 font-semibold text-accent underline" onClick={() => { setGone(0); pick([]) }}>Aufräumen</button></>}</> : undefined}>
          {data.games.length === 0 && <p className="text-muted">Noch keine Partien. Lade welche von Lichess oder Chess.com, oder spiele gegen den Computer.</p>}
          {gone > 0 && !picked && <div className="mb-3"><Note tone="good" title={gone === 1 ? 'Eine Partie gelöscht' : `${gone} Partien gelöscht`} /></div>}
          {picked && (
            <div className="sticky top-0 z-10 -mx-1 mb-2 space-y-2 border-b border-line bg-surface px-1 py-2">
              <p className="font-semibold">Was möchtest du löschen?</p>
              <div className="flex flex-wrap gap-2">
                <Button className="!min-h-10 !text-sm" onClick={() => void db.games.toCollection().primaryKeys().then(pick)}>Alle</Button>
                <Button className="!min-h-10 !text-sm" onClick={() => void db.games.where('at').below(Date.now() - MONTH).primaryKeys().then(pick)}>Älter als 30 Tage</Button>
                {picked.size > 0 && <Button className="!min-h-10 !text-sm" onClick={() => pick([])}>Keine</Button>}
              </div>
              {sure && <Note tone="warn" title={picked.size === 1 ? 'Eine Partie endgültig löschen?' : `${picked.size} Partien endgültig löschen?`}>Analyse und Übungen dazu verschwinden auch, hier und im Konto. Im Fortschritt zählen sie dann nicht mehr mit.</Note>}
              <div className="flex gap-2">
                {sure ? <Button variant="danger" onClick={() => void remove()}>Ja, löschen</Button> : <Button variant="danger" className="disabled:opacity-50" disabled={!picked.size} onClick={() => setSure(true)}>{picked.size} löschen</Button>}
                <Button onClick={() => { setSure(false); setPicked(null) }}>Abbrechen</Button>
              </div>
            </div>
          )}
          {!picked && data.pending.length > 0 && <Button className="mb-3" onClick={() => void queueGames(data.pending as string[])}>{data.pending.length} {data.pending.length === 1 ? 'Partie' : 'Partien'} analysieren</Button>}
          <ul className="divide-y divide-line">
            {data.games.map((g) => {
              const o = outcomeOf(g)
              const cls = 'flex min-h-16 w-full items-center gap-3 rounded-xl px-1 py-2 text-left hover:bg-accent-soft'
              const row = (
                <>
                  <span aria-hidden className={`w-6 text-center text-lg font-bold ${MARK[o][1]}`}>{MARK[o][0]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-semibold">{g.myColor === 'w' ? '○' : '●'} gegen {g.myColor === 'w' ? g.black : g.white}</span>
                    <span className="block truncate text-sm text-muted">{o}, {formatDate(g.at)}{g.openingName ? `, ${g.openingName}` : ''}</span>
                  </span>
                  <span className="shrink-0 text-right text-sm text-muted">
                    {g.report ? <><b className="text-ink tabular-nums">{Math.round(g.report.accuracy)} %</b><br />{g.report.blunders} Patzer</> : g.state === 'running' ? `${Math.round((g.evals.length / (g.moves.length + 1)) * 100)} %` : 'offen'}
                  </span>
                </>
              )
              return (
                <li key={g.id}>
                  {picked ? (
                    <label className={`${cls} cursor-pointer`}>
                      <input type="checkbox" className="h-6 w-6 shrink-0 accent-[var(--accent)]" checked={picked.has(g.id)} onChange={() => toggle(g.id)} />
                      {row}
                    </label>
                  ) : (
                    <Link to={`/partien/${encodeURIComponent(g.id)}`} className={cls}>{row}</Link>
                  )}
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
