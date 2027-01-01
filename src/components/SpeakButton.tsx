import { useEffect, useState } from 'react'
import type { CoachId } from '../lib/coach'
import { useSettings } from '../lib/settings'
import { hasVoice, speak } from '../lib/stimme'

/** Gibt es Aufnahmen für diesen Coach? */
function useVoice(id: CoachId) {
  const [ok, setOk] = useState(false)
  useEffect(() => {
    let live = true
    void hasVoice(id).then((x) => live && setOk(x))
    return () => { live = false }
  }, [id])
  return ok
}

export function SpeakButton({ id, text, className = 'text-muted hover:bg-sunken hover:text-ink' }: { id: CoachId; text: () => string; className?: string }) {
  const s = useSettings()
  if (!useVoice(id) || !s || s.voice === 'aus') return null
  return (
    <button type="button" aria-label="Anhören" onClick={() => void speak(id, text())} className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${className}`}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8.500 8.500 0 0 1 0 11" /></svg>
    </button>
  )
}
