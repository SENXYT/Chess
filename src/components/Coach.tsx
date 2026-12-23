import { useEffect, useRef, useState, type ReactNode } from 'react'
import { canSpeak, COACHES, coachById, hush, say, speak, type CoachId, type Mood, type Say } from '../lib/coach'
import { saveSettings, useSettings } from '../lib/settings'
import { Note, NOTE, type Tone } from './ui'

/** null = ohne Coach */
export function useCoach(): CoachId | null {
  const c = useSettings()?.coachId
  return c === 'aus' ? null : c || 'frieda'
}

const INK = '#131c33'
/** Die Trainer sind Schachfiguren mit Gesicht: Bauer, Turm und Springer. Selbst gezeichnet. */
export function CoachFace({ id, mood = 'normal', className = 'h-14 w-14' }: { id: CoachId; mood?: Mood; className?: string }) {
  const eye = (x: number, y: number, r = 3.4) => (mood === 'froh' ? <path d={`M${x - 4.5} ${y + 1.5}q4.500 -6 9 0`} fill="none" /> : <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />)
  const mouth = (x: number, y: number, w = 8) => <path d={mood === 'froh' ? `M${x - w} ${y - 1}q${w} ${w * 1.5} ${w * 2} 0z` : mood === 'ernst' ? `M${x - w * 0.8} ${y + 3}q${w * 0.8} -5 ${w * 1.6} 0` : `M${x - w * 0.8} ${y}q${w * 0.8} 5 ${w * 1.6} 0`} fill={mood === 'froh' ? '#fff' : 'none'} />
  return (
    <svg viewBox="0 0 100 100" className={`shrink-0 ${className}`} role="img" aria-label={`${coachById(id).name}, dein Coach`} stroke={INK} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
      {id === 'frieda' && (
        <>
          <path d="M34 60c-2 12-7 18-14 25h60c-7-7-12-13-14-25z" fill="#f2a900" />
          <rect x="14" y="84" width="72" height="12" rx="3" fill="#ffd84a" />
          <circle cx="50" cy="36" r="29" fill="#ffd84a" />
          <rect x="29" y="61" width="42" height="8" rx="4" fill="#ffd84a" />
          <circle cx="32" cy="43" r="4.500" fill="#f58b6b" stroke="none" />
          <circle cx="68" cy="43" r="4.500" fill="#f58b6b" stroke="none" />
          {eye(40, 34)}{eye(60, 34)}{mouth(50, 46)}
        </>
      )}
      {id === 'konrad' && (
        <>
          <path d="M28 40h44l4 45H24z" fill="#5d86e8" />
          <rect x="14" y="84" width="72" height="12" rx="3" fill="#8fb0ff" />
          <path d="M20 6h14v9h9V6h14v9h9V6h14v26l-8 10H28l-8-10z" fill="#8fb0ff" />
          <path d="M32 50l13 3M68 50l-13 3" strokeWidth="5" />
          {eye(40, 60)}{eye(60, 60)}
          <path d="M50 67c-5-4-14-2-17 4 6 2 13 2 17-1 4 3 11 3 17 1-3-6-12-8-17-4z" fill={INK} stroke="none" />
          {mood !== 'normal' && <path d={mood === 'froh' ? 'M44 76q6 5 12 0' : 'M44 79q6 -4 12 0'} fill="none" />}
        </>
      )}
      {id === 'jojo' && (
        <>
          <path d="M33 85c-2-16 12-20 13-32-6 3-10 4-15 9-5 5-15 3-16-6-1-7 14-19 18-32L30 7l13 9c26-3 42 18 42 43 0 11-2 17-2 26z" fill="#ff8a65" />
          <path d="M46 16c22 2 32 22 27 44 6-4 10-2 13 0 0-26-16-47-40-44z" fill="#c2410c" />
          <rect x="14" y="84" width="72" height="12" rx="3" fill="#ff8a65" />
          {eye(46, 33, 4)}
          <circle cx="21" cy="55" r="2" fill={INK} stroke="none" />
          {mood === 'froh' ? <path d="M23 63q9 1 14 -8l3 5q-6 9 -14 8z" fill="#fff" /> : <path d={mood === 'ernst' ? 'M25 62q6 -5 11 -4' : 'M24 62q8 1 13 -6'} fill="none" />}
        </>
      )}
    </svg>
  )
}

function useVoice() {
  const [ok, setOk] = useState(canSpeak)
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return
    const on = () => setOk(canSpeak()) // Stimmen laden in manchen Browsern erst später
    speechSynthesis.addEventListener?.('voiceschanged', on)
    return () => speechSynthesis.removeEventListener?.('voiceschanged', on)
  }, [])
  return ok
}

function SpeakButton({ id, text }: { id: CoachId; text: () => string }) {
  if (!useVoice()) return null
  return (
    <button type="button" aria-label="Vorlesen" onClick={() => speak(id, text())} className="-mr-1 -mt-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-surface/60">
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9v6h4l5 4V5L8 9zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8.500 8.500 0 0 1 0 11" /></svg>
    </button>
  )
}

/** Liest von selbst vor, wenn das eingeschaltet ist und sich der Text ändert. */
function useAutoSpeak(id: CoachId | null, text: () => string) {
  const on = useSettings()?.coachVoice
  const last = useRef('')
  useEffect(() => {
    if (!on || !id) return
    const now = text()
    if (!now || now === last.current) return
    last.current = now
    const t = setTimeout(() => speak(id, now), 250)
    return () => clearTimeout(t)
  })
  useEffect(() => hush, [])
}

/** Wie `Note`, aber gesagt vom Coach. Ohne Coach bleibt der normale Hinweis. */
export function CoachNote({ tone, title, icon, line, seed = '', mood, children, actions }: { tone: Tone; title: string; icon?: string; line?: Say | null; seed?: string | number; mood?: Mood; children?: ReactNode; actions?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => box.current?.innerText ?? ''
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
              {line && <p>{say(id, line, seed)}</p>}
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
export function CoachSays({ line, seed, mood = 'normal', children }: { line: Say | null; seed: string | number; mood?: Mood; children?: ReactNode }) {
  const id = useCoach()
  const box = useRef<HTMLDivElement>(null)
  const text = () => box.current?.innerText ?? ''
  useAutoSpeak(id, text)
  if (!id) return children ? <div className="space-y-1">{children}</div> : null
  return (
    <div className="flex items-end gap-3">
      <CoachFace id={id} mood={mood} className="h-20 w-20 lg:h-24 lg:w-24" />
      <div className="flex min-w-0 flex-1 gap-1 rounded-xl rounded-bl-none bg-accent-soft p-3">
        <div ref={box} className="min-w-0 flex-1 space-y-1">
          {line && <p className="text-lg font-bold leading-snug">{say(id, line, seed)}</p>}
          {children}
        </div>
        <SpeakButton id={id} text={text} />
      </div>
    </div>
  )
}

/** Auswahl mit Gesicht und Vorstellung */
export function CoachPicker({ onPick }: { onPick?: () => void }) {
  const s = useSettings()
  if (!s) return null
  const pick = (coachId: CoachId | 'aus') => void saveSettings({ coachId }).then(onPick)
  return (
    <div role="radiogroup" aria-label="Coach" className="grid grid-cols-1 gap-2">
      {COACHES.map((c) => (
        <button key={c.id} role="radio" aria-checked={s.coachId === c.id} onClick={() => pick(c.id)} className={`flex min-h-20 items-center gap-3 rounded-xl p-3 text-left ${s.coachId === c.id ? 'bg-accent-soft ring-2 ring-accent' : 'bg-sunken hover:bg-accent-soft'}`}>
          <CoachFace id={c.id} mood={s.coachId === c.id ? 'froh' : 'normal'} className="h-16 w-16" />
          <span className="min-w-0">
            <b>{s.coachId === c.id ? '✓ ' : ''}{c.name}</b>, {c.kind}
            <span className="block text-muted">„{say(c.id, 'vorstellung', 0)}“</span>
          </span>
        </button>
      ))}
      <button role="radio" aria-checked={s.coachId === 'aus'} onClick={() => pick('aus')} className={`min-h-11 rounded-xl px-3 text-left font-semibold ${s.coachId === 'aus' ? 'bg-accent-soft ring-2 ring-accent' : 'text-muted hover:bg-accent-soft'}`}>{s.coachId === 'aus' ? '✓ ' : ''}Ohne Coach</button>
    </div>
  )
}
