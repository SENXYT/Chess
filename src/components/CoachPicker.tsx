import { COACHES } from '../data/coaches'
import { coachById, say, type CoachId } from '../lib/coach'
import { saveSettings, useSettings } from '../lib/settings'
import { hush, speak } from '../lib/stimme'
import { CoachFace } from './CoachFace'
import { SpeakButton } from './SpeakButton'

/** Auswahl mit Gesicht und Vorstellung. Beim Antippen stellt sich der Coach vor. */
export function CoachPicker() {
  const s = useSettings()
  if (!s) return null
  const chosen = s.coachId && s.coachId !== 'aus' ? coachById(s.coachId) : null
  const pick = (coachId: CoachId | 'aus') => {
    if (coachId === 'aus' || s.voice === 'aus') hush()
    else void speak(coachId, say(coachId, 'vorstellung', 0))
    void saveSettings({ coachId })
  }
  return (
    <div className="space-y-3">
      <div role="radiogroup" aria-label="Coach" className="grid grid-cols-3 gap-2">
        {COACHES.map((c) => {
          const on = c.id === chosen?.id
          return (
            <button key={c.id} role="radio" aria-checked={on} onClick={() => pick(c.id)} className={`flex flex-col items-center rounded-xl px-1 pb-2 pt-3 text-center ${on ? 'bg-accent-soft ring-2 ring-accent' : 'bg-sunken hover:bg-accent-soft'}`}>
              <CoachFace id={c.id} mood={on ? 'froh' : 'normal'} className="h-16 w-16 sm:h-20 sm:w-20" />
              <b className="mt-1 hyphens-auto leading-tight">{on ? '✓ ' : ''}{c.name}</b>
              <span className="mt-0.5 text-xs leading-tight text-muted sm:text-sm">{c.kind}</span>
            </button>
          )
        })}
      </div>
      {chosen && <div className="flex items-start gap-1 rounded-xl bg-accent-soft p-3"><p className="min-w-0 flex-1">„{say(chosen.id, 'vorstellung', 0)}“</p><SpeakButton id={chosen.id} text={() => say(chosen.id, 'vorstellung', 0)} /></div>}
      <button role="radio" aria-checked={s.coachId === 'aus'} onClick={() => pick('aus')} className={`min-h-11 w-full rounded-xl px-3 text-left font-semibold ${s.coachId === 'aus' ? 'bg-accent-soft ring-2 ring-accent' : 'text-muted hover:bg-accent-soft'}`}>{s.coachId === 'aus' ? '✓ ' : ''}Ohne Coach</button>
    </div>
  )
}
