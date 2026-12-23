import type { ReactNode } from 'react'
import { coachById, type CoachId, type Mood } from '../lib/coach'

const INK = '#131c33'
const SKIN = '#ffd9b8'

/** Die Trainer als Spielfiguren mit Sockel. Selbst gezeichnet, keine Vorlagen aus Filmen. */
export function CoachFace({ id: raw, mood = 'normal', className = 'h-14 w-14' }: { id: CoachId; mood?: Mood; className?: string }) {
  const { id, name } = coachById(raw)
  const happy = mood === 'froh', stern = mood === 'ernst'
  const eye = (x: number, y: number, r = 3) => (happy ? <path d={`M${x - 4} ${y + 1.5}q4 -5.500 8 0`} fill="none" /> : <circle cx={x} cy={y} r={r} fill={INK} stroke="none" />)
  const eyes = (y: number, d = 9, r?: number) => <>{eye(50 - d, y, r)}{eye(50 + d, y, r)}</>
  /** Augenbrauen: `t` > 0 = böse */
  const brows = (y: number, t: number, d = 9, w = 5) => <path d={`M${50 - d - w} ${y - t}L${50 - d + w} ${y + t}M${50 + d + w} ${y - t}L${50 + d - w} ${y + t}`} fill="none" strokeWidth="3.500" />
  const mouth = (y: number, w = 7) => <path d={happy ? `M${50 - w} ${y - 1}q${w} ${w * 1.4} ${w * 2} 0z` : stern ? `M${50 - w * 0.8} ${y + 3}q${w * 0.8} -5 ${w * 1.6} 0` : `M${50 - w * 0.8} ${y}q${w * 0.8} 4.500 ${w * 1.6} 0`} fill={happy ? '#fff' : 'none'} />
  const base = (fill: string) => <rect x="14" y="86" width="72" height="11" rx="3" fill={fill} />
  const ears = <path d="M27 50a5 5.500 0 1 0 2 9M73 50a5 5.500 0 1 1-2 9" fill={SKIN} />
  const head = <ellipse cx="50" cy="52" rx="22" ry="23" fill={SKIN} />

  const art: Record<CoachId, ReactNode> = {
    merlin: (
      <>
        <path d="M27 60c-4 12-8 19-11 27h68c-3-8-7-15-11-27z" fill="#6d4bd1" />
        {head}
        <path d="M28 54c0 26 10 36 22 41 12-5 22-15 22-41-5 6-8 7-12 6-4-3-7-3-10-1-3-2-6-2-10 1-4 1-7 0-12-6z" fill="#f4f1ff" />
        {eyes(48)}<path d="M36 41q5 -4 10 0M54 41q5 -4 10 0" fill="none" stroke="#f4f1ff" strokeWidth="5" />
        {mouth(66, 5)}
        <path d="M22 38c8-3 12-20 32-35 1 8 0 12-3 15 8 5 13 13 27 20-18 6-38 6-56 0z" fill="#6d4bd1" />
        <path d="M46 20l1.500 4 4 .5-3 2.500 1 4-3.500-2.200-3.500 2.200 1-4-3-2.500 4-.5z" fill="#ffd23d" strokeWidth="1.500" />
        {base('#8d70e6')}
      </>
    ),
    sherlock: (
      <>
        <path d="M18 87c3-10 12-14 20-15h24c8 1 17 5 20 15z" fill="#8a6a44" />
        <path d="M34 72l16 14 16-14-5-5H39z" fill="#b08a5a" />
        {ears}{head}
        <path d="M27 42l-3 17c4 0 6-3 7-8M73 42l3 17c-4 0-6-3-7-8" fill="#8a6a44" />
        <path d="M27 41c0-18 9-27 23-27s23 9 23 27c-14-5-32-5-46 0z" fill="#b08a5a" />
        <path d="M50 14v23M38 18c-3 6-4 12-4 20M62 18c3 6 4 12 4 20" fill="none" strokeWidth="1.800" />
        <path d="M27 41c-7 0-11 2-13 6 8 2 14 0 17-5zM73 41c7 0 11 2 13 6-8 2-14 0-17-5z" fill="#8a6a44" />
        <circle cx="50" cy="13" r="3" fill="#8a6a44" />
        {eyes(51)}{brows(45, stern ? 2 : 0.8)}
        <path d="M50 52l-3 8h5" fill="none" strokeWidth="2" />
        {happy ? mouth(66, 5) : <path d="M44 67h9" fill="none" />}
        <path d="M53 67c5 0 7 2 10 8h9c1 7-2 11-7 11s-7-4-7-9" fill="#5b3a1e" />
        {base('#c9a877')}
      </>
    ),
    robin: (
      <>
        <path d="M18 87c3-11 12-15 21-16h22c9 1 18 5 21 16z" fill="#2f8f4e" />
        <path d="M39 71l11 9 11-9" fill="#f3e3c3" />
        {ears}{head}
        <path d="M29 48c0-6 4-10 9-12h26c5 3 8 7 7 13-4-3-6-6-8-9-8 4-22 4-28 0-1 4-3 6-6 8z" fill="#c4682a" />
        {eyes(52)}{brows(46, stern ? 1.5 : -0.8)}{mouth(63)}
        <path d="M44 74q6 5 12 0l-6 7z" fill="#c4682a" />
        <path d="M17 41c14-1 22-24 40-26 10 6 17 15 20 23-16 6-38 9-60 3z" fill="#3fae63" />
        <path d="M57 26c8-12 18-18 32-20-4 12-12 21-27 25z" fill="#e5484d" /><path d="M60 28c8-6 15-11 23-17" fill="none" strokeWidth="1.800" />
        {base('#7ccf95')}
      </>
    ),
    mulan: (
      <>
        <path d="M27 40c-3 20-3 32 2 42h42c5-10 5-22 2-42z" fill="#2a2036" />
        <circle cx="50" cy="13" r="9" fill="#2a2036" /><path d="M35 9l30 9" fill="none" stroke="#ffd23d" strokeWidth="4" />
        <path d="M18 87c3-10 12-14 20-15h24c8 1 17 5 20 15z" fill="#d5383d" />
        <path d="M36 72l14 15 14-15" fill="#ffd23d" /><path d="M42 72l8 9 8-9" fill="#fff" />
        {head}
        <path d="M27 54c0-22 10-33 23-33s23 11 23 33c-5-6-9-13-11-21-8 6-20 7-26 3-2 7-5 13-9 18z" fill="#2a2036" />
        <circle cx="35" cy="59" r="3.500" fill="#f58b8b" stroke="none" /><circle cx="65" cy="59" r="3.500" fill="#f58b8b" stroke="none" />
        {eyes(52)}{brows(45.500, stern ? 1.8 : 0.4, 9, 4)}{mouth(64, 6)}
        {base('#f08a5d')}
      </>
    ),
    herzkoenigin: (
      <>
        <path d="M16 87c0-12 9-20 18-22h32c9 2 18 10 18 22z" fill="#c81e3a" />
        <path d="M22 66q28 18 56 0l-6-8H28z" fill="#fff" /><path d="M32 60l3 12M44 62l1 14M56 62l-1 14M68 60l-3 12" fill="none" strokeWidth="1.800" />
        <path d="M24 40c-6 10-4 20 4 24h44c8-4 10-14 4-24z" fill="#3a1420" />
        <ellipse cx="50" cy="47" rx="22" ry="22" fill="#ffdfcf" />
        <circle cx="35" cy="54" r="4.500" fill="#ff7b7b" stroke="none" /><circle cx="65" cy="54" r="4.500" fill="#ff7b7b" stroke="none" />
        {eyes(46)}{brows(39, happy ? 0.5 : stern ? 3.5 : 2.4)}
        {happy ? mouth(57, 7) : <path d={stern ? 'M42 62q8 -10 16 0z' : 'M45 60q5 -4 10 0'} fill={stern ? '#7a1022' : 'none'} />}
        <path d="M26 31L22 7l13 11L50 3l15 15L78 7l-4 24c-16-5-32-5-48 0z" fill="#ffd23d" />
        <path d="M50 27c-8-5-7-11-3-11 2 0 3 2 3 3 0-1 1-3 3-3 4 0 5 6-3 11z" fill="#c81e3a" strokeWidth="1.800" />
        {base('#f0566e')}
      </>
    ),
    dracula: (
      <>
        <path d="M10 87c4-16 10-30 14-44 6 8 12 20 14 29h24c2-9 8-21 14-29 4 14 10 28 14 44z" fill="#b3172f" />
        <path d="M22 87c1-9 8-14 16-16h24c8 2 15 7 16 16z" fill="#1f1a2e" />
        <path d="M42 71l8 16 8-16z" fill="#fff" /><path d="M50 73l-9-4v9zM50 73l9-4v9z" fill="#b3172f" />
        <path d="M28 46l-6-9 1 17zM72 46l6-9-1 17z" fill="#dfe6ee" />
        <ellipse cx="50" cy="47" rx="22" ry="25" fill="#dfe6ee" />
        <path d="M27 45c-2-23 9-33 23-33s25 10 23 33c-3-6-5-12-9-15-6 0-10 3-14 11-4-8-8-11-14-11-4 3-6 9-9 15z" fill="#1f1a2e" />
        {eyes(49)}{brows(43, happy ? 0.5 : stern ? 2.6 : 1.6)}
        <path d={happy ? 'M40 59q10 11 20 0z' : 'M41 61q9 4 18 0'} fill={happy ? '#7a1022' : 'none'} />
        <path d={happy ? 'M43 60.500l2 6 2.500-5zM52.500 61.500l2.500 5 2-6z' : 'M43 62l2 6 2-5.500zM53 62.500l2 5.500 2-6z'} fill="#fff" strokeWidth="1.500" />
        {base('#5a4a7d')}
      </>
    ),
    hook: (
      <>
        <path d="M27 40c-9 10-10 28-5 38h56c5-10 4-28-5-38z" fill="#26202b" />
        <path d="M18 87c3-10 12-14 20-15h24c8 1 17 5 20 15z" fill="#b3172f" /><path d="M41 71h18l-3 9 3 7H41l3-7z" fill="#fff" />
        {head}
        {eye(41, 50)}<path d="M52 45h15l-2 9q-5 4-10 0z" fill="#26202b" /><path d="M29 41l24 5" fill="none" strokeWidth="2.500" />
        <path d="M35 43q6 -4 11 0" fill="none" strokeWidth="3.500" />
        <path d="M50 60c-7-4-13 0-17 0-4 0-5-5-9-4 0 8 9 12 15 10 5-1 8-2 11-5 3 3 6 4 11 5 6 2 15-2 15-10-4-1-5 4-9 4-4 0-10-4-17 0z" fill="#26202b" stroke="none" />
        {happy ? <path d="M43 68q7 7 14 0z" fill="#fff" /> : <path d={stern ? 'M45 71q5 -4 10 0' : 'M45 69q5 3 10 0'} fill="none" />}
        <path d="M12 37c10-4 14-28 38-29 24 1 28 25 38 29-10 6-20 1-38 1s-28 5-38-1z" fill="#b3172f" />
        <path d="M12 37c10-4 14-28 38-29 24 1 28 25 38 29" fill="none" stroke="#ffd23d" strokeWidth="2" />
        <circle cx="50" cy="23" r="6" fill="#fff" strokeWidth="2" /><path d="M48 22.500v.1M52 22.500v.1M42 32l16-3M42 29l16 3" strokeWidth="2.500" />
        <path d="M84 87v-9h7v9M87.500 78c0-6 7-5 7-12 0-6-9-7-10-1" fill="none" strokeWidth="3.500" />
        {base('#e0a03a')}
      </>
    ),
    grinsekatze: (
      <>
        <path d="M24 87c0-10 8-16 16-18h20c8 2 16 8 16 18z" fill="#d94fa0" /><path d="M30 78h40" fill="none" stroke="#7b2d8e" strokeWidth="5" />
        <path d="M20 34L18 8l20 12h24L82 8l-2 26z" fill="#d94fa0" /><path d="M25 25l-1-9 8 6zM75 25l1-9-8 6z" fill="#7b2d8e" strokeWidth="1.500" />
        <ellipse cx="50" cy="46" rx="36" ry="28" fill="#f27cc0" />
        <path d="M50 18v10M40 20l3 8M60 20l-3 8M14 42l11 2M15 54l10-3M86 42l-11 2M85 54l-10-3" fill="none" stroke="#7b2d8e" strokeWidth="5" />
        <ellipse cx="37" cy="40" rx="7" ry={stern ? 5 : 7.500} fill="#fff27a" /><ellipse cx="63" cy="40" rx="7" ry={stern ? 5 : 7.500} fill="#fff27a" />
        <path d={happy ? 'M34 40h6M60 40h6' : 'M37 35v10M63 35v10'} strokeWidth="4" />
        <path d="M47 49h6l-3 3.500z" fill="#7b2d8e" strokeWidth="1.500" />
        <path d={stern ? 'M28 56q22 12 44 0-6 12-22 12t-22-12z' : 'M22 51q28 14 56 0-5 22-28 22T22 51z'} fill="#fff" />
        <path d={stern ? 'M39 60v6M50 62v6M61 60v6' : 'M32 55v11M41 57.500v14M50 58v15M59 57.500v14M68 55v11'} fill="none" strokeWidth="1.800" />
        {base('#f7a8d6')}
      </>
    ),
  }
  return (
    <svg viewBox="0 0 100 100" className={`shrink-0 ${className}`} role="img" aria-label={`${name}, dein Coach`} stroke={INK} strokeWidth="2.600" strokeLinejoin="round" strokeLinecap="round">
      {art[id]}
    </svg>
  )
}
