import { useEffect, useRef, useState } from 'react'
import { coachById, type CoachId, type Mood } from '../lib/coach'
import { saveSettings, useSettings } from '../lib/settings'
import { hush } from '../lib/stimme'
import { CoachPortrait } from './CoachFace'
import { CoachPicker } from './CoachPicker'
import { Button, CloseButton, Segmented, Toggle } from './ui'

/** Gesicht des Coaches zum Antippen: Wo immer er auftaucht, kann man ihn wechseln oder stumm schalten. */
export function CoachButton({ id, mood, className = 'h-11 w-11' }: { id: CoachId; mood?: Mood; className?: string }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" aria-label={`${coachById(id).name}, dein Coach. Coach wechseln`} onClick={() => setOpen(true)} className="shrink-0 rounded-full hover:brightness-95">
        <CoachPortrait id={id} mood={mood} className={className} />
      </button>
      {open && <CoachDialog onClose={() => setOpen(false)} />}
    </>
  )
}

export function CoachDialog({ onClose }: { onClose: () => void }) {
  const s = useSettings()
  const box = useRef<HTMLDialogElement>(null)
  useEffect(() => { hush(); box.current?.showModal() }, [])
  return (
    <dialog ref={box} aria-label="Coach wechseln" onClose={onClose} onClick={(e) => { if (e.target === box.current) box.current?.close() }} className="m-auto max-h-[92dvh] w-[min(34rem,94vw)] overflow-y-auto rounded-2xl bg-surface p-5 text-ink backdrop:bg-black/60 sm:p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <h2 className="text-xl font-bold">Dein Coach</h2>
        <CloseButton label="Schließen" onClick={() => box.current?.close()} />
      </div>
      {s && (
        <div className="mb-4">
          <p className="mb-2 font-semibold">Stimme</p>
          <Segmented label="Stimme des Coaches" value={s.voice} onChange={(voice) => { hush(); void saveSettings({ voice }) }} options={[{ value: 'immer', label: 'Sofort' }, { value: 'tippen', label: 'Erst auf Tippen' }, { value: 'aus', label: 'Aus' }]} />
          <div className="mt-1"><Toggle label="Töne beim Ziehen" checked={s.sound} onChange={(sound) => void saveSettings({ sound })} /></div>
        </div>
      )}
      <CoachPicker />
      <Button variant="primary" className="mt-4 w-full" onClick={() => box.current?.close()}>Fertig</Button>
    </dialog>
  )
}
