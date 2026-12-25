import { useEffect, useRef, useState, type ReactNode } from 'react'
import { COACHES } from '../data/coaches'
import { coachById, fresh, say, type CoachId, type Mood, type Say } from '../lib/coach'
import { saveSettings, useSettings } from '../lib/settings'
import { hasVoice, hush, speak } from '../lib/stimme'
import { CoachFace } from './CoachFace'
import { Note, NOTE, type Tone } from './ui'

export { CoachFace } from './CoachFace'

/** null = ohne Coach */
export function useCoach(): CoachId | null {
  const c = useSettings()?.coachId
  return c === 'aus' ? null : coachById(c || 'merlin').id
}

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

export function SpeakButton({ id, text, className = 'text-ink hover:bg-surface/60' }: { id: CoachId; text: () => string; className?: string }) {
  const s = useSettings()
  if (!useVoice(id) || !s) return null
  return (
    <button type="button" aria-label="Anhören" onClick={() => void speak(id, text())} className={`-mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${className}`}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8.500 8.500 0 0 1 0 11" /></svg>
    </button>
  )
}

/** Zusammenfassungen und Begrüßung, die seit dem Öffnen der App schon gesprochen wurden */
const saidOnce = new Set<string>()

/** Spricht von selbst, wenn das eingeschaltet ist und sich der Text ändert. `once` = beim Zurückkommen auf die Seite nicht noch einmal. */
export function useAutoSpeak(id: CoachId | null, text: () => string, once = false) {
  const on = useSettings()?.voice !== 'tippen'
  const loaded = !!useSettings()
  const last = useRef('')
  useEffect(() => {
    if (!on || !loaded || !id) return
    const now = text()
    const key = `${id}|${now}`
    if (!now.trim() || now === last.current || (once && saidOnce.has(key))) return
    // Erst sprechen, wenn der Text kurz stehen bleibt (die Antwort des Gegners kommt oft etwas später dazu)
    const t = setTimeout(() => {
      last.current = now
      void speak(id, now, () => { if (once) saidOnce.add(key) }, true)
    }, 250)
    return () => clearTimeout(t)
  })
  useEffect(() => hush, [])
}

/** Spruch für diese Rückmeldung: bleibt beim Neuzeichnen stehen und wiederholt sich danach möglichst lange nicht. */
function useLine(id: CoachId | null, line: Say | null | undefined, seed: string | number, fixed = false): string | null {
  const kept = useRef<{ key: string; text: string } | null>(null)
  if (!id || !line) return null
  if (fixed) return say(id, line, seed)
  const key = `${id}|${line}|${seed}`
  if (kept.current?.key !== key) kept.current = { key, text: fresh(id, coachById(id).lines[line]) }
  return kept.current.text
}

/** Wie `Note`, aber gesagt vom Coach. Ohne Coach bleibt der normale Hinweis. */
export function CoachNote({ tone, title, icon, line, seed = '', mood, also, children, actions }: { /** wird mitgesprochen, steht aber woanders auf der Seite */ also?: string[]; tone: Tone; title: string; icon?: string; line?: Say | null; seed?: string | number; mood?: Mood; children?: ReactNode; actions?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => [box.current?.innerText ?? '', ...(also ?? [])].join('\n')
  const words = useLine(id, line, seed)
  useAutoSpeak(id, text)
  const n = NOTE[tone]
  if (!id) return <Note tone={tone} title={title} icon={icon}>{children}{actions}</Note>
  return (
    <div role="status" className="flex items-end gap-2">
      <CoachFace id={id} mood={mood ?? (tone === 'good' ? 'froh' : tone === 'info' ? 'normal' : 'ernst')} className="h-16 w-16" />
      <div className={`relative min-w-0 flex-1 rounded-xl rounded-bl-none p-3 ${n.cls}`}>
        <div className="flex gap-1">
          <div ref={box} className="min-w-0 flex-1">
            <p className="font-bold"><span aria-hidden className="mr-1.5">{icon ?? n.icon}</span>{title}</p>
            <div className="mt-0.5 space-y-1 text-ink">
              {words && <p>{words}</p>}
              {children}
            </div>
          </div>
          <SpeakButton id={id} text={text} />
        </div>
        {actions}
      </div>
    </div>
  )
}

/** Freie Sprechblase, z. B. für Zusammenfassungen */
export function CoachSays({ line, seed, mood = 'normal', once, also, children }: { /** nicht bei jedem Besuch der Seite neu sprechen */ once?: boolean; also?: string[]; line: Say | null; seed: string | number; mood?: Mood; children?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => [box.current?.innerText ?? '', ...(also ?? [])].join('\n')
  const words = useLine(id, line, seed, once)
  useAutoSpeak(id, text, once)
  if (!id) return children ? <div className="space-y-1">{children}</div> : null
  return (
    <div className="flex items-end gap-3">
      <CoachFace id={id} mood={mood} className="h-20 w-20 lg:h-24 lg:w-24" />
      <div className="flex min-w-0 flex-1 gap-1 rounded-xl rounded-bl-none bg-accent-soft p-3">
        <div ref={box} className="min-w-0 flex-1 space-y-1">
          {words && <p className="text-lg font-bold leading-snug">{words}</p>}
          {children}
        </div>
        <SpeakButton id={id} text={text} />
      </div>
    </div>
  )
}

/** Auswahl mit Gesicht und Vorstellung. Beim Antippen stellt sich der Coach vor. */
export function CoachPicker() {
  const s = useSettings()
  if (!s) return null
  const chosen = s.coachId && s.coachId !== 'aus' ? coachById(s.coachId) : null
  const pick = (coachId: CoachId | 'aus') => {
    if (coachId === 'aus') hush()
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
