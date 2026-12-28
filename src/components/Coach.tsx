import { useEffect, useRef, type ReactNode } from 'react'
import { coachById, fresh, say, type CoachId, type Mood, type Say } from '../lib/coach'
import { useSettings } from '../lib/settings'
import { hush, speak } from '../lib/stimme'
import { CoachButton } from './CoachMenu'
import { SpeakButton } from './SpeakButton'
import { NOTE, type Tone } from './ui'

export { CoachFace, CoachPortrait } from './CoachFace'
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

const TEXT: Record<Tone, string> = { good: 'text-good', bad: 'text-bad', warn: 'text-warn', info: 'text-ink' }

/** Rückmeldung zu einer Antwort: Zeichen, Überschrift, Text. Mit Coach stehen sein Gesicht und der Lautsprecher daneben. */
export function CoachNote({ tone, title, icon, line, seed = '', mood, also, children, actions }: { /** wird mitgesprochen, steht aber woanders auf der Seite */ also?: string[]; tone: Tone; title: string; icon?: string; line?: Say | null; seed?: string | number; mood?: Mood; children?: ReactNode; actions?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => [box.current?.innerText ?? '', ...(also ?? [])].join('\n')
  const words = useLine(id, line, seed)
  useAutoSpeak(id, text)
  const n = NOTE[tone]
  return (
    <div role="status">
      <div className="flex items-start gap-3">
        <div ref={box} className="min-w-0 flex-1">
          <p className={`flex gap-2.5 text-[1.375rem] font-bold leading-tight ${TEXT[tone]}`}>{(icon ?? (tone !== 'info' && n.icon)) && <span aria-hidden>{icon ?? n.icon}</span>}<span className="min-w-0">{title}</span></p>
          <div className="mt-2 space-y-1.5">
            {words && <p>{words}</p>}
            {children}
          </div>
        </div>
        {id && (
          <div className="flex shrink-0 flex-col items-center gap-1">
            <CoachButton id={id} mood={mood ?? (tone === 'good' ? 'froh' : tone === 'info' ? 'normal' : 'ernst')} />
            <SpeakButton id={id} text={text} />
          </div>
        )}
      </div>
      {actions}
    </div>
  )
}

/** Der Coach sagt etwas, z. B. eine Zusammenfassung */
export function CoachSays({ line, seed, mood = 'normal', once, also, children }: { /** nicht bei jedem Besuch der Seite neu sprechen */ once?: boolean; also?: string[]; line: Say | null; seed: string | number; mood?: Mood; children?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => [box.current?.innerText ?? '', ...(also ?? [])].join('\n')
  const words = useLine(id, line, seed, once)
  useAutoSpeak(id, text, once)
  if (!id) return children ? <div className="space-y-1">{children}</div> : null
  return (
    <div className="flex items-start gap-3">
      <CoachButton id={id} mood={mood} className="h-12 w-12" />
      <div ref={box} className="min-w-0 flex-1 space-y-1 pt-0.5">
        {words && <p className="text-lg font-semibold leading-snug">{words}</p>}
        {children}
      </div>
      <SpeakButton id={id} text={text} />
    </div>
  )
}
