import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { AnalysisStatus } from '../components/AnalysisStatus'
import { Crop } from '../components/Crop'
import { Button, LinkButton, Loading, Note, Page, Segmented } from '../components/ui'
import { useDay } from '../components/useDay'
import { FEHLER } from '../data/bilder'
import { db, type SrsCard } from '../lib/db'
import { mistakePicture } from '../lib/picture'
import { saveSettings, useSettings } from '../lib/settings'
import { dueCards, mistakeGroups } from '../lib/srs'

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

export default function Mistakes() {
  const day = useDay()
  const d = useLiveQuery(async () => ({ due: await dueCards(['mistake']), cards: await db.cards.where('kind').equals('mistake').toArray() }), [day])
  if (!d) return <Loading />
  return (
    <Page title="Eigene Fehler" back="/ueben">
      <div className="mx-auto grid max-w-lg grid-cols-1 gap-x-16 gap-y-6 lg:max-w-none lg:grid-cols-2">
        <Crop picture={mistakePicture(d.due[0] ?? d.cards[0]) ?? FEHLER} cols={5} rows={3} className="rounded-xl" />
        <div className="space-y-6">
          <OwnMistakes cards={d.cards} due={d.due.length} />
          {!d.cards.length && <LinkButton to="/partien" variant="primary" className="w-full">Partien laden</LinkButton>}
          <AnalysisStatus />
        </div>
      </div>
    </Page>
  )
}
