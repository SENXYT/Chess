import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Board } from '../components/Board'
import { Button, Loading, Note, Page, Panel, Segmented } from '../components/ui'
import { SIGNATURE, type OpeningDef } from '../data/openings'
import { playMoves, START_FEN } from '../lib/chess'
import type { OpeningMode } from '../lib/db'
import { resetOpenings, setOpeningMode, useRepertoire } from '../lib/openings-store'
import { refreshOpeningBlock } from '../lib/session'
import { saveSettings } from '../lib/settings'

export const MODES: { value: OpeningMode; label: string }[] = [{ value: 'kann', label: 'Kann ich' }, { value: 'lernen', label: 'Lernen' }, { value: 'aus', label: 'Später' }]
export const chooseMode = async (id: string, mode: OpeningMode) => {
  await setOpeningMode(id, mode)
  await saveSettings({ openingsChosen: true })
  await refreshOpeningBlock()
}

/** Zweistufiger Knopf: löscht erst nach der zweiten Bestätigung. */
export function ResetButton({ ids, label, text }: { ids: string[]; label: string; text: string }) {
  const [ask, setAsk] = useState(false)
  const [done, setDone] = useState(false)
  if (done) return <Note tone="good" title="Alles auf Anfang">Die Varianten sind wieder neu.</Note>
  if (!ask) return <Button onClick={() => setAsk(true)}>{label}</Button>
  return (
    <div className="space-y-3">
      <p>{text}</p>
      <div className="flex flex-wrap gap-2">
        <Button variant="danger" onClick={() => void resetOpenings(ids).then(() => refreshOpeningBlock()).then(() => { setAsk(false); setDone(true) })}>Ja, von vorn anfangen</Button>
        <Button variant="ghost" onClick={() => setAsk(false)}>Abbrechen</Button>
      </div>
    </div>
  )
}

/** Hier sagt man selbst, welche Eröffnungen man kann, lernen will oder erst einmal weglässt. */
export default function OpeningChoice() {
  const nav = useNavigate()
  const rep = useRepertoire()
  if (!rep) return <Loading />
  const learning = rep.openings.filter((o) => o.mode === 'lernen').length
  const row = ({ def, mode }: { def: OpeningDef; mode: OpeningMode }) => (
    <li key={def.id} className="flex gap-4 border-t border-line pt-4">
      <div className="w-28 shrink-0 self-start overflow-hidden rounded-xl"><Board fen={playMoves(START_FEN, SIGNATURE[def.id]!).at(-1)!.after} orientation={def.color} coords={false} label={`So sieht ${def.name} aus`} /></div>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div>
          <h3 className="text-lg font-bold leading-tight">{def.name}</h3>
          <p className="text-sm text-muted">Du spielst {def.color === 'w' ? 'Weiß' : 'Schwarz'}.</p>
        </div>
        <div className="mt-auto"><Segmented label={def.name} value={mode} options={MODES} onChange={(m) => void chooseMode(def.id, m)} /></div>
      </div>
    </li>
  )
  return (
    <Page title="Was kannst du schon?" lead="Sag bei jeder Eröffnung, wie es aussieht. Du kannst das jederzeit ändern." back="/eroeffnungen">
      <div className="space-y-6">
        <ul className="space-y-1">
          <li><b>Kann ich:</b> kommt nicht mehr als neu dran. Du kannst kurz prüfen, ob es noch sitzt.</li>
          <li><b>Lernen:</b> kommt Variante für Variante in dein Training.</li>
          <li><b>Später:</b> lässt dich erst einmal in Ruhe.</li>
        </ul>
        {learning > 4 && <Note tone="info" title={`Du lernst gerade ${learning} Eröffnungen`}>Das geht. Mit höchstens vier auf einmal kommst du aber schneller voran.</Note>}
        {(['w', 'b'] as const).map((c) => (
          <section key={c}>
            <h2 className="mb-3 text-xl font-bold">Mit {c === 'w' ? 'Weiß' : 'Schwarz'}</h2>
            <ul className="grid grid-cols-1 gap-x-16 gap-y-4 lg:grid-cols-2">{rep.openings.filter((o) => o.def.color === c).map(row)}</ul>
          </section>
        ))}
        <Button variant="primary" className="w-full sm:w-auto" onClick={() => void saveSettings({ openingsChosen: true }).then(() => nav('/eroeffnungen'))}>Fertig</Button>
        <Panel title="Alles von vorn">
          <p className="mb-3 text-muted">Vergisst, was du bei allen Eröffnungen gelernt hast. Deine Auswahl „Lernen“ und „Später“ und deine eigenen Varianten bleiben.</p>
          <ResetButton ids={rep.openings.map((o) => o.def.id)} label="Alle Eröffnungen neu anfangen" text="Alle Varianten sind dann wieder neu, auch die unter „Kann ich“. Das lässt sich nicht rückgängig machen." />
        </Panel>
      </div>
    </Page>
  )
}
