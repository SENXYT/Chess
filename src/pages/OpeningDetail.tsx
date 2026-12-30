import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useParams } from 'react-router-dom'
import { Board } from '../components/Board'
import { MoveIcon } from '../components/Moves'
import { LineViewer } from '../components/LineViewer'
import { Button, LinkButton, Loading, Note, Page, Panel, Segmented, type Tone } from '../components/ui'
import { canPunish, loadReplies, type Replies } from '../lib/antworten'
import { playMoves, START_FEN } from '../lib/chess'
import { download } from '../lib/backup'
import { db } from '../lib/db'
import { markLineKnown, useRepertoire } from '../lib/openings-store'
import { isKnown, linesToPgn, pgnToLines, type LineProgress } from '../lib/repertoire'
import { refreshOpeningBlock } from '../lib/session'
import { chooseMode, MODES, ResetButton } from './OpeningChoice'

const STATE: Record<LineProgress['state'], { icon: string; text: string; cls: string }> = {
  sicher: { icon: '✓', text: 'sitzt', cls: 'text-good' },
  gelernt: { icon: '◐', text: 'wird gefestigt', cls: 'text-accent' },
  bekannt: { icon: '✓', text: 'kannst du', cls: 'text-good' },
  neu: { icon: '○', text: 'neu', cls: 'text-warn' },
  gesperrt: { icon: '–', text: 'später', cls: 'text-muted' },
}
const SECTIONS = [
  { key: 'haupt', title: 'Kernvarianten' },
  { key: 'strafe', title: 'Typische Fehler bestrafen' },
  { key: 'anti', title: 'Wenn der Gegner etwas anderes spielt' },
  { key: 'eigene', title: 'Eigene Varianten' },
] as const

export default function OpeningDetail() {
  const { id } = useParams()
  const rep = useRepertoire()
  const [replies, setReplies] = useState<Replies | null>(null)
  useEffect(() => void loadReplies().then(setReplies).catch(() => {}), [])
  const file = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<{ tone: Tone; title: string; text?: string } | null>(null)
  const o = rep?.openings.find((x) => x.def.id === id)
  const removed = useLiveQuery(() => db.userLines.filter((u) => u.openingId === id && !!u.hidden).primaryKeys(), [id]) ?? []
  const mistakes = useMemo(() => (!!replies && !!o && canPunish(o.lines.filter(isKnown).map((l) => l.line), replies)), [replies, o])
  if (!rep) return <Loading />
  if (!o) return <Navigate to="/eroeffnungen" replace />
  const { def, lines, mode } = o
  const learned = lines.filter(isKnown)
  const next = lines.find((l) => l.state === 'neu')
  const know = (id: string, yes: boolean) => void markLineKnown(id, yes).then(() => refreshOpeningBlock())

  const importPgn = async (text: string) => {
    try {
      const parsed = pgnToLines(text)
      if (!parsed.length) throw new Error('In der Datei stehen keine Züge.')
      const now = Date.now(), moves = (l: { san: string }[]) => l.map((m) => m.san).join(' ')
      const seen = new Set(lines.map((l) => moves(l.line.steps)))
      const fresh = parsed.filter((l) => !seen.has(moves(l.moves)) && seen.add(moves(l.moves)))
      const old = parsed.length - fresh.length, note = old ? { text: `${old === 1 ? 'Eine war' : `${old} waren`} schon da.` } : {}
      if (!fresh.length) return setMsg({ tone: 'info', title: 'Keine neuen Varianten', ...note })
      await db.userLines.bulkPut(fresh.map((l, i) => ({ id: `eigene-${now}-${i}`, openingId: def.id, color: def.color, name: l.name.replace(`${def.name}: `, ''), moves: l.moves, createdAt: now, override: false })))
      setMsg({ tone: 'good', title: `${fresh.length} ${fresh.length === 1 ? 'Variante' : 'Varianten'} hinzugefügt`, ...note })
    } catch (e) {
      setMsg({ tone: 'bad', title: 'Import nicht möglich', text: (e as Error).message })
    }
  }

  return (
    <Page title={def.name} lead={`${def.color === 'w' ? 'Weiß' : 'Schwarz'}: ${def.short}`} back="/eroeffnungen">
      <div className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Panel title="Kannst du das schon?">
            <Segmented label={def.name} value={mode} options={MODES} onChange={(m) => void chooseMode(def.id, m)} />
            <p className="mt-2 text-sm text-muted">{{ kann: 'Kommt nicht mehr als neu dran. Prüfe ab und zu, ob es noch sitzt.', lernen: 'Kommt Variante für Variante in dein Training.', aus: 'Kommt gerade nicht im Training vor. Üben kannst du hier trotzdem.' }[mode]}</p>
          </Panel>
          <Panel title="Üben">
            <div className="grid grid-cols-1 gap-2">
              {next && <LinkButton variant="primary" to={`/eroeffnungen/${def.id}/lernen/${next.line.id}`}>Lernen: {next.line.name}</LinkButton>}
              {learned.length > 0 ? (
                <>
                  <LinkButton to={`/eroeffnungen/abfragen?eroeffnung=${def.id}`}>{mode === 'kann' ? 'Prüfen, ob es sitzt' : 'Abfragen: alle gelernten Stellungen'}</LinkButton>
                  {mistakes && <LinkButton to={`/eroeffnungen/${def.id}/strafen`}>Fehler des Gegners bestrafen</LinkButton>}
                  <LinkButton to={`/eroeffnungen/${def.id}/ernstfall`}>Ernstfall: Partie mit dieser Eröffnung</LinkButton>
                </>
              ) : (
                <p className="px-1 text-muted">Abfragen und Ernstfall öffnen sich, sobald du die erste Variante gelernt oder als bekannt markiert hast.</p>
              )}
              <LinkButton to={`/taktik/ueben?eroeffnung=${def.id}`}>Taktikaufgaben aus dieser Eröffnung</LinkButton>
            </div>
          </Panel>
          <Panel title="Varianten">
            {SECTIONS.map(({ key, title }) => {
              const l = lines.filter((x) => x.line.section === key)
              if (!l.length) return null
              return (
                <section key={key} className="mb-4 last:mb-0">
                  <h3 className="mb-1 font-semibold text-muted">{title}</h3>
                  <ul className="divide-y divide-line">
                    {l.map((x) => (
                      <li key={x.line.id} className="py-2">
                        <details>
                          <summary className="flex min-h-11 cursor-pointer items-center gap-3">
                            <span aria-hidden className={`w-5 text-center font-bold ${STATE[x.state].cls}`}>{STATE[x.state].icon}</span>
                            <span className="flex-1 font-semibold">{x.line.name}</span>
                            <span className={`text-sm ${STATE[x.state].cls}`}>{STATE[x.state].text}</span>
                          </summary>
                          <div className="space-y-2 pb-2 pl-8">
                            <p>{x.line.when}</p>
                            <p className="flex flex-wrap gap-x-2 text-sm text-muted">{playMoves(START_FEN, x.line.steps.map((s) => s.san)).map((m, i) => <span key={i} className="inline-flex items-center gap-1">{i % 2 === 0 && `${i / 2 + 1}. `}<MoveIcon m={m} /></span>)}</p>
                            <div className="flex flex-wrap gap-2">
                              {x.state === 'gesperrt' ? (
                                <Button onClick={() => void db.lineStates.put({ id: x.line.id, unlocked: true })}>Jetzt schon freischalten</Button>
                              ) : (
                                <LinkButton to={`/eroeffnungen/${def.id}/lernen/${x.line.id}`}>{x.state === 'neu' ? 'Lernen' : 'Noch einmal ansehen'}</LinkButton>
                              )}
                              {(x.state === 'neu' || x.state === 'gesperrt') && <Button onClick={() => know(x.line.id, true)}>Kann ich schon</Button>}
                              {x.state === 'bekannt' && mode !== 'kann' && <Button onClick={() => know(x.line.id, false)}>Doch noch lernen</Button>}
                              <LinkButton variant="ghost" to={`/eroeffnungen/${def.id}/bearbeiten/${x.line.id}`}>Ändern</LinkButton>
                            </div>
                          </div>
                        </details>
                      </li>
                    ))}
                  </ul>
                </section>
              )
            })}
            <div className="mt-3 flex flex-wrap gap-2 border-t border-line pt-3">
              <LinkButton to={`/eroeffnungen/${def.id}/bearbeiten/neu`}>Eigene Variante</LinkButton>
              <Button onClick={() => file.current?.click()}>PGN laden</Button>
              <Button onClick={() => download(`${def.id}.pgn`, linesToPgn(def.name, lines.map((l) => l.line)), 'application/x-chess-pgn')}>PGN speichern</Button>
              {removed.length > 0 && <Button onClick={() => void db.userLines.bulkDelete(removed)}>{removed.length === 1 ? 'Entfernte Variante' : `${removed.length} entfernte Varianten`} zurückholen</Button>}
            </div>
            <input ref={file} type="file" accept=".pgn,.txt,application/x-chess-pgn,text/plain" className="hidden" aria-label="PGN-Datei" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) await importPgn(await f.text()) }} />
            {msg && <div className="mt-3"><Note tone={msg.tone} title={msg.title}>{msg.text}</Note></div>}
          </Panel>
        </div>
        <div className="space-y-4">
          {learned.length > 0 && (
            <Panel title="Von vorn anfangen">
              <p className="mb-3 text-muted">Vergisst, was du hier gelernt hast. Danach beginnst du wieder mit der ersten Variante.</p>
              <ResetButton ids={[def.id]} label={`${def.name} neu anfangen`} text="Alle Varianten sind dann wieder neu. Das lässt sich nicht rückgängig machen." />
            </Panel>
          )}
          <Panel title="Grundidee"><p>{def.idea}</p></Panel>
          <Panel title="Typische Pläne">
            <h3 className="font-semibold">Deine</h3>
            <ul className="mb-3 list-disc space-y-1 pl-5">{def.myPlans.map((p) => <li key={p}>{p}</li>)}</ul>
            <h3 className="font-semibold">Die des Gegners</h3>
            <ul className="list-disc space-y-1 pl-5">{def.theirPlans.map((p) => <li key={p}>{p}</li>)}</ul>
          </Panel>
          <Panel title="Typische Bauernstruktur">
            <div className="max-w-sm"><Board fen={def.structure.fen} orientation={def.color} label="Typische Stellung" /></div>
            <p className="mt-3">{def.structure.text}</p>
          </Panel>
          <Panel title="Häufige Fallen">
            {def.traps.map((t) => (
              <details key={t.title} className="border-b border-line py-2 last:border-0">
                <summary className="flex min-h-11 cursor-pointer items-center font-semibold">{t.title}</summary>
                <p className="mb-3">{t.text}</p>
                <LineViewer moves={t.moves} color={def.color} />
              </details>
            ))}
          </Panel>
        </div>
      </div>
    </Page>
  )
}
