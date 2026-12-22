import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link } from 'react-router-dom'

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANTS: Record<Variant, string> = {
  primary: 'bg-accent text-accent-ink hover:brightness-110 disabled:opacity-50',
  secondary: 'bg-surface text-ink border border-line hover:border-accent disabled:opacity-50',
  ghost: 'text-accent hover:bg-accent-soft disabled:opacity-40',
  danger: 'bg-surface text-bad border border-bad hover:bg-bad-soft',
}
const BASE = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 py-2 text-center text-base font-semibold leading-tight transition'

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
    <div className="mx-auto w-full max-w-5xl px-4 pb-10 pt-4 lg:pt-8">
      <header className="mb-5 flex items-start gap-2">
        {back && <BackLink to={back} />}
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold leading-tight lg:text-3xl">{title}</h1>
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
    <Link to={to} aria-label={label} className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-2xl text-accent hover:bg-accent-soft">
      <span aria-hidden>←</span>
    </Link>
  )
}

export function Panel({ title, children, className = '', aside }: { title?: string; children: ReactNode; className?: string; aside?: ReactNode }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface p-4 ${className}`}>
      {(title || aside) && (
        <div className="mb-3 flex items-baseline justify-between gap-3">
          {title && <h2 className="text-lg font-bold">{title}</h2>}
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
          className={`min-h-10 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-semibold ${o.value === value ? 'bg-surface text-ink shadow-sm' : 'text-muted hover:text-ink'}`}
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
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-2 w-full overflow-hidden rounded-full bg-sunken">
      <div className={`h-full rounded-full transition-[width] ${bg}`} style={{ width: `${pct}%` }} />
    </div>
  )
}

export type Tone = 'good' | 'bad' | 'warn' | 'info'
const NOTE: Record<Tone, { cls: string; icon: string }> = {
  good: { cls: 'bg-good-soft text-good', icon: '✓' },
  bad: { cls: 'bg-bad-soft text-bad', icon: '✕' },
  warn: { cls: 'bg-warn-soft text-warn', icon: '!' },
  info: { cls: 'bg-accent-soft text-accent', icon: 'i' },
}
/** Rückmeldung mit Symbol UND Text, nie nur über Farbe. */
export function Note({ tone, title, icon, children }: { tone: Tone; title: string; icon?: string; children?: ReactNode }) {
  const n = NOTE[tone]
  return (
    <div role="status" className={`flex gap-3 rounded-xl p-3 ${n.cls}`}>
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

/** Brett + Bedienfeld: am Handy untereinander (Brett randlos), am PC nebeneinander. */
export function BoardLayout({ top, board, children }: { top?: ReactNode; board: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-6xl lg:grid lg:grid-cols-[minmax(0,min(calc(100dvh-7rem),42rem))_minmax(18rem,1fr)] lg:gap-6 lg:px-6 lg:py-6">
      <div className="lg:col-start-1">
        {top && <div className="flex min-h-12 items-center gap-2 px-3 py-1 lg:px-0">{top}</div>}
        {board}
      </div>
      <div className="flex flex-col gap-3 px-3 py-3 lg:px-0 lg:pt-14">{children}</div>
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

export const inputCls = 'min-h-11 w-full rounded-xl border border-line bg-bg px-3 py-2 text-base text-ink placeholder:text-muted'
