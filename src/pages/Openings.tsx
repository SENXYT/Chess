import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, Button, LinkButton, Loading, Page, Panel } from '../components/ui'
import type { OpeningDef } from '../data/openings'
import { db } from '../lib/db'
import { dueOpeningItems, nextNewLine, useRepertoire } from '../lib/openings-store'
import { readyForMore, type LineProgress } from '../lib/repertoire'

export default function Openings() {
  const rep = useRepertoire()
  const due = useLiveQuery(() => dueOpeningItems(), [])
  const [ask, setAsk] = useState<string | null>(null)
  if (!rep || !due) return <Loading />
  const ready = readyForMore(rep.byId)
  const next = nextNewLine(rep)
  const group = (g: OpeningDef['group'], on = true) => rep.openings.filter((o) => o.def.group === g && o.unlocked === on)
  const card = (o: { def: OpeningDef; lines: LineProgress[] }) => {
    const learned = o.lines.filter((l) => l.state === 'gelernt' || l.state === 'sicher').length
    const total = o.lines.reduce((n, l) => n + l.total, 0)
    const solid = o.lines.reduce((n, l) => n + l.solid, 0)
    return (
      <Link key={o.def.id} to={`/eroeffnungen/${o.def.id}`} className="block rounded-2xl border border-line bg-surface p-4 hover:border-accent">
        <span className="flex items-baseline justify-between gap-2">
          <span className="text-lg font-bold">{o.def.name}</span>
          <span className="shrink-0 rounded-full border border-line px-2 text-sm">{o.def.color === 'w' ? '○ Weiß' : '● Schwarz'}</span>
        </span>
        <span className="mb-3 block text-sm text-muted">{o.def.short}</span>
        <Bar label={`${o.def.name}: sicher gelernte Stellungen`} value={total ? solid / total : 0} tone="good" />
        <span className="mt-1 block text-sm text-muted">{learned} von {o.lines.length} Varianten gelernt, {solid} von {total} Stellungen sitzen</span>
      </Link>
    )
  }
  return (
    <Page title="Eröffnungen" lead="Dein Repertoire: die Züge, die du immer spielst.">
      <div className="space-y-6">
        <Panel>
          {due.length > 0 ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p><b>{due.length} {due.length === 1 ? 'Stellung ist' : 'Stellungen sind'} heute fällig.</b><br /><span className="text-muted">Kurz abfragen, bevor du sie vergisst.</span></p>
              <LinkButton to="/eroeffnungen/abfragen" variant="primary">Jetzt abfragen</LinkButton>
            </div>
          ) : next ? (
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <p><b>Nichts fällig.</b><br /><span className="text-muted">Als Nächstes neu: {next.line.name} ({rep.openings.find((o) => o.def.id === next.line.openingId)?.def.name})</span></p>
              <LinkButton to={`/eroeffnungen/${next.line.openingId}/lernen/${next.line.id}`} variant="primary">Neue Variante lernen</LinkButton>
            </div>
          ) : (
            <p><b>Alles gelernt und nichts fällig.</b></p>
          )}
        </Panel>
        <section>
          <h2 className="mb-3 text-xl font-bold">Deine Start-Eröffnungen</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{group('start').map(card)}</div>
        </section>
        {group('spaeter').length > 0 && (
          <section>
            <h2 className="mb-3 text-xl font-bold">Freigeschaltet</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{group('spaeter').map(card)}</div>
          </section>
        )}
        <section>
          <h2 className="text-xl font-bold">Bekannt</h2>
          <p className="mb-3 text-muted">Diese kennst du schon. Hier reicht gelegentliches Auffrischen.</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">{group('bekannt').map(card)}</div>
        </section>
        {group('spaeter', false).length > 0 && (
          <section>
            <h2 className="text-xl font-bold">Weitere Eröffnungen</h2>
            <p className="mb-3 max-w-prose text-muted">{ready ? 'Deine vier Start-Eröffnungen sitzen. Such dir eine neue aus.' : 'Am besten erst, wenn die Kernvarianten deiner vier Start-Eröffnungen sicher sitzen. Zu viele Eröffnungen auf einmal bringen dich nur durcheinander.'}</p>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {group('spaeter', false).map((o) => (
                <li key={o.def.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3">
                  <span><b>{o.def.name}</b><br /><span className="text-sm text-muted">{o.def.color === 'w' ? 'Weiß' : 'Schwarz'}, {o.def.short}</span></span>
                  {ask === o.def.id ? (
                    <Button variant="danger" onClick={() => void db.openingStates.put({ id: o.def.id, unlocked: true })}>Trotzdem freischalten</Button>
                  ) : (
                    <Button variant={ready ? 'primary' : 'secondary'} onClick={() => (ready ? void db.openingStates.put({ id: o.def.id, unlocked: true }) : setAsk(o.def.id))}>Freischalten</Button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Page>
  )
}
