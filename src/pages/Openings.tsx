import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Bar, Button, LinkButton, Loading, Page, Panel } from '../components/ui'
import { Crop } from '../components/Crop'
import { TheoryFromGames } from '../components/Theorie'
import { useDay } from '../components/useDay'
import { SIGNATURE, type OpeningDef } from '../data/openings'
import { playMoves, START_FEN } from '../lib/chess'
import type { OpeningMode } from '../lib/db'
import { dueOpeningItems, nextNewLine, useRepertoire } from '../lib/openings-store'
import { isKnown, type LineProgress } from '../lib/repertoire'
import { useSettings } from '../lib/settings'
import { chooseMode } from './OpeningChoice'

type Opening = { def: OpeningDef; mode: OpeningMode; lines: LineProgress[] }
const pictureOf = (def: OpeningDef) => ({ fen: playMoves(START_FEN, SIGNATURE[def.id]!).at(-1)!.after, side: def.color, label: `So beginnt ${def.name}` })
const side = (o: Opening) => <span className="shrink-0 text-sm text-muted">{o.def.color === 'w' ? '○ Weiß' : '● Schwarz'}</span>

export default function Openings() {
  const rep = useRepertoire()
  const s = useSettings()
  const day = useDay()
  const due = useLiveQuery(() => dueOpeningItems(), [day])
  if (!rep || !due || !s) return <Loading />
  const next = nextNewLine(rep, s.style)
  const by = (m: OpeningMode) => rep.openings.filter((o) => o.mode === m)
  const asking = !s.openingsChosen
  const card = (o: Opening) => {
    const total = o.lines.reduce((n, l) => n + l.total, 0)
    const solid = o.lines.reduce((n, l) => n + l.solid, 0)
    return (
      <Link key={o.def.id} to={`/eroeffnungen/${o.def.id}`} className="group flex gap-4">
        <span className="w-28 shrink-0"><Crop picture={pictureOf(o.def)} view={[2, 2]} cols={4} rows={4} className="rounded-xl transition group-hover:brightness-105" /></span>
        <span className="min-w-0 flex-1">
        <span className="flex items-baseline justify-between gap-2"><span className="text-lg font-bold">{o.def.name}</span>{side(o)}</span>
        <span className="mb-2.5 block text-[0.9375rem] leading-snug text-muted">{o.def.short}</span>
        <Bar label={`${o.def.name}: sicher gelernte Stellungen`} value={total ? solid / total : 0} tone="good" />
        <span className="mt-1 block text-sm text-muted">{o.lines.filter(isKnown).length} von {o.lines.length} Varianten gelernt, {solid} von {total} Stellungen sitzen</span>
        </span>
      </Link>
    )
  }
  return (
    <Page title="Eröffnungen" back="/ueben" lead="Die ersten Züge, die du immer spielst.">
      <div className="space-y-8">
        {asking && (
          <Panel title="Welche Eröffnungen kannst du schon?">
            <p className="mb-3 text-muted">Dann übst du nur, was du wirklich noch lernen willst.</p>
            <LinkButton to="/eroeffnungen/auswahl" variant="primary">Eröffnungen auswählen</LinkButton>
          </Panel>
        )}
        <Panel>
          {due.length > 0 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p><b>{due.length} {due.length === 1 ? 'Stellung ist' : 'Stellungen sind'} heute fällig.</b><br /><span className="text-muted">Kurz abfragen, bevor du sie vergisst.</span></p>
              <LinkButton to="/eroeffnungen/abfragen" variant={asking ? 'secondary' : 'primary'}>Jetzt abfragen</LinkButton>
            </div>
          ) : next ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p><b>Nichts fällig.</b><br /><span className="text-muted">Als Nächstes neu: {next.line.name} ({rep.openings.find((o) => o.def.id === next.line.openingId)?.def.name})</span></p>
              <LinkButton to={`/eroeffnungen/${next.line.openingId}/lernen/${next.line.id}`} variant={asking ? 'secondary' : 'primary'}>Neue Variante lernen</LinkButton>
            </div>
          ) : (
            <p><b>Heute ist nichts fällig.</b><br /><span className="text-muted">{by('lernen').length ? 'Alle Varianten, die du lernst, kennst du schon.' : 'Du lernst gerade keine Eröffnung.'} Wenn du magst, such dir unten eine neue aus.</span></p>
          )}
        </Panel>
        <TheoryFromGames />
        {by('lernen').length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Das lernst du gerade</h2>
            <div className="grid grid-cols-1 gap-x-10 gap-y-7 lg:grid-cols-2">{by('lernen').map(card)}</div>
          </section>
        )}
        {by('kann').length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Das kannst du schon</h2>
            <ul className="grid grid-cols-1 gap-x-10 gap-y-3 lg:grid-cols-2">
              {by('kann').map((o) => (
                <li key={o.def.id} className="space-y-2 border-t border-line pt-4">
                  <span className="flex items-baseline justify-between gap-2"><Link className="text-lg font-bold hover:underline" to={`/eroeffnungen/${o.def.id}`}><span aria-hidden className="mr-1.5 text-good">✓</span>{o.def.name}</Link>{side(o)}</span>
                  <LinkButton to={`/eroeffnungen/abfragen?eroeffnung=${o.def.id}`}>Prüfen, ob es sitzt</LinkButton>
                </li>
              ))}
            </ul>
          </section>
        )}
        {by('aus').length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Für später</h2>
            <ul className="grid grid-cols-1 gap-x-10 gap-y-3 lg:grid-cols-2">
              {by('aus').map((o) => (
                <li key={o.def.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="min-w-0"><Link className="font-bold hover:underline" to={`/eroeffnungen/${o.def.id}`}>{o.def.name}</Link><br /><span className="text-sm text-muted">Du spielst {o.def.color === 'w' ? 'Weiß' : 'Schwarz'}</span></span>
                  <span className="flex gap-1">
                    <Button variant="ghost" className="!px-3" aria-label={`${o.def.name}: Kann ich`} onClick={() => void chooseMode(o.def.id, 'kann')}>Kann ich</Button>
                    <Button className="!px-3" aria-label={`${o.def.name}: Lernen`} onClick={() => void chooseMode(o.def.id, 'lernen')}>Lernen</Button>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {!asking && <LinkButton to="/eroeffnungen/auswahl">Auswahl ändern oder neu anfangen</LinkButton>}
      </div>
    </Page>
  )
}
