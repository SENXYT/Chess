import { useEffect, useRef, type ReactNode } from 'react'
import { coachById, fresh, say, type CoachId, type Mood, type Say } from '../lib/coach'
import { useSettings } from '../lib/settings'
import { hush, speak } from '../lib/stimme'
import { CoachButton } from './CoachMenu'
import { SpeakButton } from './SpeakButton'
import { Note, NOTE, type Tone } from './ui'

export { CoachFace } from './CoachFace'
export { CoachButton } from './CoachMenu'
export { CoachPicker } from './CoachPicker'
export { SpeakButton } from './SpeakButton'

/** null = ohne Coach */
export function useCoach(): CoachId | null {
  const c = useSettings()?.coachId
  return c === 'aus' ? null : coachById(c || 'merlin').id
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
    if (document.querySelector('dialog[open]')) return // gerade wird der Coach gewechselt, dann stellt er sich vor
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
      <CoachButton id={id} mood={mood ?? (tone === 'good' ? 'froh' : tone === 'info' ? 'normal' : 'ernst')} className="h-16 w-16" />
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
      <CoachButton id={id} mood={mood} className="h-20 w-20 lg:h-24 lg:w-24" />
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
