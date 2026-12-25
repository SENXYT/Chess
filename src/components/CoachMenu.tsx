import { useEffect, useRef, useState } from 'react'
import { coachById, type CoachId, type Mood } from '../lib/coach'
import { saveSettings, useSettings } from '../lib/settings'
import { hush } from '../lib/stimme'
import { CoachFace } from './CoachFace'
import { CoachPicker } from './CoachPicker'
import { Button, Segmented } from './ui'

/** Gesicht des Coaches zum Antippen: Wo immer er auftaucht, kann man ihn wechseln oder stumm schalten. */
export function CoachButton({ id, mood, className = '' }: { id: CoachId; mood?: Mood; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={`${coachById(id).name}, dein Coach. Coach wechseln`} onClick={() => setOpen(true)} className="shrink-0 rounded-xl hover:brightness-110">
        <CoachFace id={id} mood={mood} className={className} />
      </button>
      {open && <CoachDialog onClose={() => setOpen(false)} />}
    </>
  )
}

function CoachDialog({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { hush(); box.current?.showModal() }, [])
  return (
    <dialog ref={box} aria-label="Coach wechseln" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current?.close() }} className="m-auto max-h-[92dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-xl bg-surface p-4 text-ink backdrop:bg-black/60 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Dein Coach</h2>
        <Button variant="ghost" className="!px-2 text-xl" aria-label="Schließen" onClick={() => box.current?.close()}>✕</Button>
      </div>
      {s && (
        <div className="mb-4">
          <Segmented label="Wann soll der Coach sprechen?" value={s.voice} onChange={(voice) => { hush(); void saveSettings({ voice }) }} options={[{ value: 'immer', label: 'Spricht sofort' }, { value: 'tippen', label: 'Erst auf Tippen' }]} />
        </div>
      )}
      <CoachPicker />
      <Button variant="primary" className="mt-4 w-full" onClick={() => box.current?.close()}>Fertig</Button>
    </dialog>
  )
}
