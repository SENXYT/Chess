import { useEffect, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 disabled:opacity-50',
  secondary: 'bg-sunken text-ink hover:bg-line disabled:opacity-50',
  ghost: 'text-accent hover:bg-accent-soft disabled:opacity-40',
  danger: 'bg-bad-soft text-bad hover:brightness-95',
}
const BASE = 'inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-center text-base font-semibold leading-tight transition'

export function Button({ variant = 'secondary', className = '', ...p }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" {...p} className={`${BASE} ${VARIANTS[variant]} ${className}`} />
}

export function LinkButton({ to, variant = 'secondary', className = '', children }: { to: string; variant?: Variant; className?: string; children: ReactNode }) {
  return (
    <Link to={to} className={`${BASE} ${VARIANTS[variant]} ${className}`}>
      {children}
    </Link>
  )
}

export function Page({ title, lead, back, actions, children }: { title: string; lead?: ReactNode; back?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl px-6 pb-12 pt-5 lg:px-16 lg:pt-6">
      <header className="mb-6 flex items-start gap-2">
        {back && <BackLink to={back} />}
        <div className="min-w-0 flex-1">
          <h1 className="text-[2rem] font-bold leading-tight lg:text-[2.75rem]">{title}</h1>
          {lead && <p className="mt-1 max-w-prose text-muted">{lead}</p>}
        </div>
        {actions}
      </header>
      {children}
    </div>
  )
}

export function BackLink({ to, label = 'Zurück' }: { to: string; label?: string }) {
  return (
    <Link to={to} aria-label={label} className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink hover:bg-sunken">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
    </Link>
  )
}

/** Abschnitt ohne Kasten: eine feine Linie und Luft trennen, nicht Flächen. */
export function Panel({ title, children, className = '', aside }: { title?: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={`border-t border-line pb-3 pt-5 ${className}`}>
      {(title || aside) && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          {title && <h2 className="text-xl font-bold leading-tight">{title}</h2>}
          {aside && <div className="text-sm text-muted">{aside}</div>}
        </div>
      )}
      {children}
    </section>
  )
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1 rounded-xl bg-sunken p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          role="radio"
          aria-checked={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-11 flex-1 whitespace-nowrap rounded-[9px] px-2 text-[0.9375rem] sm:px-3 ${o.value === value ? 'bg-surface font-semibold text-ink shadow-[0_1px_2px_rgb(29_26_22/0.2)] dark:bg-line' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Bar({ value, label, tone = 'accent' }: { value: number; label: string; tone?: 'accent' | 'good' | 'bad' | 'warn' }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100)
  const bg = { accent: 'bg-accent', good: 'bg-good', bad: 'bg-bad', warn: 'bg-warn' }[tone]
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 w-full overflow-hidden rounded-full bg-line">
      <div className={`h-full rounded-full transition-[width] ${bg}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export type Tone = 'good' | 'bad' | 'warn' | 'info'
export const NOTE: Record<Tone, { cls: string; icon: string }> = {
  good: { cls: 'bg-good-soft text-good', icon: '✓' },
  bad: { cls: 'bg-bad-soft text-bad', icon: '✕' },
  warn: { cls: 'bg-warn-soft text-warn', icon: '!' },
  info: { cls: 'bg-accent-soft text-accent', icon: 'i' },
}
/** Rückmeldung mit Symbol UND Text, nie nur über Farbe. */
export function Note({ tone, title, icon, children }: { tone: Tone; title: string; icon?: string; children?: ReactNode }) {
  const n = NOTE[tone]
  return (
    <div role="status" className={`flex gap-3 rounded-xl p-4 ${n.cls}`}>
      <span aria-hidden className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-current text-sm font-bold leading-none">
        {icon ?? n.icon}
      </span>
      <div className="min-w-0">
        <p className="font-bold">{title}</p>
        {children && <div className="mt-0.5 space-y-1 text-ink">{children}</div>}
      </div>
    </div>
  )
}

/** Brett + Aufgabe + Bedienfeld. Am Handy steht das Brett oben und bewegt sich nie, am PC links und alles andere rechts. Am iPad im Hochformat ist es etwas kleiner, damit der Text darunter Platz hat. */
export function BoardLayout({ top, task, board, children }: { top?: ReactNode; /** steht direkt unter dem Brett */ task?: ReactNode; board: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col has-[[data-actions]]:min-h-dvh sm:max-lg:max-w-[max(24rem,calc(100dvh-27rem))] lg:grid lg:min-h-0! lg:grid-cols-[minmax(0,min(calc(100dvh-9rem),42rem))_minmax(18rem,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-12 lg:px-8 lg:py-4">
      <div className={`flex min-h-15 shrink-0 items-center gap-2 px-4 py-2 lg:col-start-1 lg:px-0 ${top ? '' : 'hidden lg:flex'}`}>{top}</div>
      {/* Niedriges Handy: Das Brett wird kleiner, damit der Text zwischen Brett und Knöpfen Platz hat */}
      <div className="shrink-0 max-sm:mx-auto max-sm:w-full max-sm:max-w-[max(17rem,calc(100dvh-22rem))] lg:col-start-1 lg:row-start-2">{board}</div>
      <div className="flex flex-1 flex-col gap-3.5 px-6 pb-5 pt-4 lg:col-start-2 lg:gap-4 lg:row-start-2 lg:px-0 lg:pt-0">
        {task}
        {children}
      </div>
    </div>
  )
}

/** Knöpfe einer Übung: Am Handy bleiben sie unten stehen, auch wenn der Text darüber länger wird. `steady` = auch am PC fest unten neben dem Brett. */
export function Actions({ steady, children }: { steady?: boolean; children: ReactNode }) {
  return (
    <div data-actions className={`sticky bottom-0 z-10 -mx-6 -mb-5 mt-auto flex flex-wrap gap-2.5 bg-bg px-6 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 *:min-h-14 *:flex-1 lg:static lg:mx-0 lg:mb-0 lg:p-0 ${steady ? '' : 'lg:mt-2'}`}>
      {children}
    </div>
  )
}

/** Kopf einer Übungsrunde: beenden, Fortschritt in Abschnitten, Zähler. */
export function RunTop({ title, i, total, onExit }: { title: string; i: number; total: number; onExit?: () => void }) {
  // Neue Aufgabe: wieder oben anfangen, sonst fehlt nach dem Lesen das halbe Brett
  useEffect(() => { window.scrollTo(0, 0) }, [i])
  return (
    <>
      {onExit && <CloseButton onClick={onExit} />}
      <div role="progressbar" aria-label={title} aria-valuenow={i} aria-valuemin={0} aria-valuemax={total} className="flex flex-1 gap-1">
        {total <= 20
          ? Array.from({ length: total }, (_, n) => <span key={n} className={`h-1 flex-1 rounded-full ${n < i ? 'bg-accent' : n === i ? 'bg-ink' : 'bg-line'}`} />)
          : <span className="h-1 flex-1 overflow-hidden rounded-full bg-line"><span className="block h-full rounded-full bg-accent" style={{ width: `${(i / total) * 100}%` }} /></span>}
      </div>
      <span className="ml-2 text-sm tabular-nums text-muted">{Math.min(i + 1, total)} / {total}</span>
    </>
  )
}

export function CloseButton({ onClick, label = 'Beenden' }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="-ml-1.5 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl hover:bg-sunken">
      <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
    </button>
  )
}

/** Abschluss einer Runde: wenig Text, mittig, Knöpfe darunter. */
export function Finish({ title, children }: { title: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex min-h-[85dvh] max-w-md flex-col justify-center gap-5 p-6">
      <h1 className="text-4xl font-bold leading-tight">{title}</h1>
      {children}
    </div>
  )
}

export function Loading({ text = 'Einen Moment …' }: { text?: string }) {
  return <p className="p-8 text-center text-muted">{text}</p>
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <label className="flex min-h-11 cursor-pointer items-center justify-between gap-4 py-1">
      <span>
        <span className="font-semibold">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-6 w-6 shrink-0 accent-[var(--accent)]" />
    </label>
  )
}

export const inputCls = 'min-h-11 w-full rounded-xl border border-line bg-bg px-4 py-2 text-base text-ink placeholder:text-muted'

/** Zugeklappter Abschnitt: erst die Überschrift mit einer Zahl, Einzelheiten auf Wunsch. */
export function Fold({ title, aside, open, children }: { title: string; aside?: ReactNode; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-t border-line">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 [&::-webkit-details-marker]:hidden">
        <h2 className="flex-1 text-lg font-bold leading-tight">{title}</h2>
        {aside && <span className="text-right text-sm text-muted">{aside}</span>}
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-muted transition-transform group-open:rotate-180"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <div className="pb-4">{children}</div>
    </details>
  )
}
