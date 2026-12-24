import type { ReactNode } from 'react'
import { coachById, type CoachId, type Mood } from '../lib/coach'

const INK = '#131c33'
const SKIN = '#ffd9b8'

/** Die Trainer als Spielfiguren mit Sockel. Selbst entworfen nach den alten Sagen und Büchern, nicht nach Filmen, Comics oder Spielen. */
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
    zeus: (
      <>
        <path d="M18 87c3-11 12-15 21-16h22c9 1 18 5 21 16z" fill="#fff" /><path d="M24 78q18 8 40-7l8 5q-22 16-46 11z" fill="#3b6fd6" />
        <path d="M27 40c-9 6-10 20-4 30h54c6-10 5-24-4-30z" fill="#e9edf5" />
        {head}
        <path d="M27 55c-2 22 8 34 23 36 15-2 25-14 23-36-3 5-7 7-11 7-4-3-8-3-12-1-4-2-8-2-12 1-4 0-8-2-11-7z" fill="#e9edf5" />
        <path d="M37 73q3 7 1 12M50 76v11M63 73q-3 7-1 12" fill="none" strokeWidth="1.800" />
        {eyes(49)}<path d={stern ? 'M35 41l11 4M65 41l-11 4' : 'M35 43q5 -4 11 0M54 43q6 -4 11 0'} fill="none" stroke="#e9edf5" strokeWidth="5" />
        {mouth(67, 6)}
        <path d="M27 42c0-18 9-27 23-27s23 9 23 27c-7-8-14-11-23-11s-16 3-23 11z" fill="#e9edf5" />
        <path d="M27 36q23 -14 46 0" fill="none" stroke="#e0a03a" strokeWidth="3" /><path d="M31 33l-4-6 7 1zM40 28l-2-7 6 4zM60 28l2-7-6 4zM69 33l4-6-7 1z" fill="#ffd23d" strokeWidth="1.800" />
        <path d="M86 40l-10 19h7l-5 18 15-23h-7l6-14z" fill="#ffd23d" />
        {base('#7ea4f0')}
      </>
    ),
    thor: (
      <>
        <path d="M16 87c2-12 12-16 22-17h24c10 1 20 5 22 17z" fill="#6b4a35" /><path d="M20 80q8-10 20-10l10 6 10-6q12 0 20 10-8-1-12 3-8-5-18 0-10-5-18 0-4-4-12-3z" fill="#efe2cc" />
        <path d="M27 40c-6 12-6 26-2 36h50c4-10 4-24-2-36z" fill="#d1492e" />
        {head}
        <path d="M28 54c-1 20 8 30 22 37 14-7 23-17 22-37-4 5-7 7-11 7-4-2-7-2-11 0-4-2-7-2-11 0-4 0-7-2-11-7z" fill="#e8613c" />
        <path d="M42 77l4 8M58 77l-4 8" fill="none" strokeWidth="1.800" /><circle cx="50" cy="86" r="3" fill="#ffd23d" strokeWidth="1.800" />
        {eyes(48)}<path d={stern ? 'M35 40l11 4M65 40l-11 4' : 'M35 42q5 -4 11 0M54 42q6 -4 11 0'} fill="none" stroke="#b93a20" strokeWidth="4.500" />
        {happy ? mouth(65, 7) : mouth(66, 5)}
        <path d="M27 42c-1-19 9-28 23-28s24 9 23 28c-6-6-10-10-13-14-8 5-19 6-26 4-1 4-4 7-7 10z" fill="#e8613c" />
        <path d="M28 33q22 7 44 0" fill="none" stroke="#8a5a34" strokeWidth="4" /><path d="M50 32l4 4-4 4-4-4z" fill="#5fc4d8" strokeWidth="1.800" />
        <path d="M87 87V58" stroke="#8a5a34" strokeWidth="5" /><path d="M76 44h20l-2 14H78z" fill="#9aa7bd" />
        {base('#f0a05a')}
      </>
    ),
    loki: (
      <>
        <path d="M18 87c3-11 12-15 21-16h22c9 1 18 5 21 16z" fill="#4b2a6b" /><path d="M36 72l14 14 14-14-6-3H42z" fill="#ff8a3d" />
        {ears}{head}
        <path d="M43 73l7 9 7-9q-7 4-14 0z" fill="#ff7a2b" />
        <circle cx="41" cy="51" r="3" fill={INK} stroke="none" />{happy ? <path d="M54 52q5 -5 10 0" fill="none" /> : <circle cx="59" cy="51" r="3" fill={INK} stroke="none" />}
        <path d={stern ? 'M35 43l10 3M65 43l-10 3' : 'M35 46l10 1M54 43q6 -5 11 -1'} fill="none" strokeWidth="3.500" />
        <path d="M50 53l-2 7h4" fill="none" strokeWidth="2" />
        <path d={happy ? 'M40 63q12 11 22-3-10 4-22 3z' : stern ? 'M43 67q8 -3 14 0' : 'M42 65q10 5 18 -4'} fill={happy ? '#fff' : 'none'} />
        <path d="M27 50c-4-14-2-24 5-30-1 5 0 7 2 8 1-10 7-18 17-24-2 6-1 9 2 12 2-4 5-6 9-7-1 5 0 8 3 11 2-1 3-3 4-5 6 10 7 22 4 35-3-5-6-10-7-15-10 4-22 3-31-2-1 7-4 12-8 17z" fill="#ff7a2b" />
        <path d="M45 15c-2 6 0 9 3 12M61 18c-1 4 0 7 2 9M35 26c0 3 1 5 3 6" fill="none" stroke="#ffd23d" strokeWidth="2.200" />
        {base('#a77bd6')}
      </>
    ),
    wukong: (
      <>
        <path d="M18 87c3-11 12-15 21-16h22c9 1 18 5 21 16z" fill="#e33b3b" /><path d="M36 72q14 14 28 0l4 5q-18 16-36 0z" fill="#ffd23d" />
        <circle cx="23" cy="48" r="9" fill="#a8622f" /><circle cx="77" cy="48" r="9" fill="#a8622f" /><circle cx="23" cy="48" r="4.500" fill="#ffd9b8" stroke="none" /><circle cx="77" cy="48" r="4.500" fill="#ffd9b8" stroke="none" />
        <path d="M24 54c-2-24 6-40 26-40s28 16 26 40c-1 15-11 24-26 24S25 69 24 54z" fill="#a8622f" />
        <path d="M43 16q2-9 7-11-1 5 1 7 4-4 8-3-3 3-2 8z" fill="#a8622f" />
        <path d="M50 42c-5-8-19-6-19 6 0 5 2 8 4 11 0 9 7 15 15 15s15-6 15-15c2-3 4-6 4-11 0-12-14-14-19-6z" fill="#ffd9b8" />
        {eyes(49, 9, 3.4)}{brows(42, stern ? 2 : -0.6)}
        <path d="M47 57.500h.1M53 57.500h.1" strokeWidth="3" />
        {happy ? mouth(64, 9) : mouth(65, 7)}
        <path d="M25 37q25 -15 50 0" fill="none" stroke={INK} strokeWidth="7.500" /><path d="M25 37q25 -15 50 0" fill="none" stroke="#ffd23d" strokeWidth="4" />
        <path d="M46 28q4 5 8 0" fill="none" stroke="#ffd23d" strokeWidth="3" />
        <path d="M89 87L79 20" stroke={INK} strokeWidth="8" /><path d="M89 87L79 20" stroke="#c81e3a" strokeWidth="4" /><path d="M80.500 30L79 20M89 87l-1.500-10" stroke="#ffd23d" strokeWidth="4.500" />
        {base('#ffb347')}
      </>
    ),
    medusa: (
      <>
        <path d="M18 87c3-11 12-15 21-16h22c9 1 18 5 21 16z" fill="#1f6f6b" /><path d="M38 71l12 13 12-13" fill="#d5efe0" />
        <path d="M30 60c-12 2-14 12-8 16M70 60c12 2 14 12 8 16M30 45C16 46 10 36 15 28M70 45c14 1 20-9 15-17M35 32C27 26 26 15 33 10M65 32c8-6 9-17 2-22M50 28c-5-7-4-15 1-20" fill="none" stroke={INK} strokeWidth="10.500" />
        <path d="M30 60c-12 2-14 12-8 16M70 60c12 2 14 12 8 16M30 45C16 46 10 36 15 28M70 45c14 1 20-9 15-17M35 32C27 26 26 15 33 10M65 32c8-6 9-17 2-22M50 28c-5-7-4-15 1-20" fill="none" stroke="#2fa39a" strokeWidth="6" />
        {[[22, 77], [78, 77], [15, 27], [85, 27], [34, 9], [66, 9], [51, 8]].map(([x, y]) => <g key={`${x}${y}`}><circle cx={x} cy={y} r="5" fill="#2fa39a" /><path d={`M${x! - 1.7} ${y! - 1}v.1M${x! + 1.7} ${y! - 1}v.1`} strokeWidth="2" /></g>)}
        <ellipse cx="50" cy="51" rx="21" ry="24" fill="#cfe8d4" />
        <path d="M29 49c0-17 8-25 21-25s21 8 21 25c-6-3-10-8-12-13-5 3-13 3-18 0-2 5-6 10-12 13z" fill="#2fa39a" />
        <path d="M35 51q6-7 12 0-6 5-12 0zM53 51q6-7 12 0-6 5-12 0z" fill="#ffe36b" strokeWidth="2" /><path d={happy ? 'M37 51h8M55 51h8' : 'M41 48v5.500M59 48v5.500'} strokeWidth="2.800" />
        <path d={stern ? 'M34 43l12 3M66 43l-12 3' : 'M34 45q6 -4 12 -1M54 44q6 -3 12 1'} fill="none" strokeWidth="3" />
        <path d={happy ? 'M42 63q8 9 16 0-8 2-16 0z' : 'M44 65q6 -4 12 0-6 4-12 0z'} fill="#8c2f5e" strokeWidth="2" />
        {base('#7fd0c4')}
      </>
    ),
    kleopatra: (
      <>
        <path d="M24 38c-5 16-6 32-4 46h60c2-14 1-30-4-46z" fill="#181a2b" />
        <path d="M28 87c2-9 10-13 16-14h12c6 1 14 5 16 14z" fill="#d79a6a" />
        <path d="M24 87c3-10 10-13 17-14 5 6 13 6 18 0 7 1 14 4 17 14z" fill="#ffd23d" /><path d="M30 82q20 10 40 0M36 77q14 9 28 0" fill="none" stroke="#1f7a8c" strokeWidth="3" />
        <ellipse cx="50" cy="50" rx="20" ry="23" fill="#d79a6a" />
        <path d="M27 58c-2-28 6-42 23-42s25 14 23 42l-6 0c0-9-1-15-3-20H36c-2 5-3 11-3 20z" fill="#181a2b" />
        <path d="M29 34h42" stroke={INK} strokeWidth="7.500" /><path d="M29 34h42" stroke="#ffd23d" strokeWidth="4" />
        <path d="M47 33c-4-6-3-12 3-13 6 1 7 7 3 13z" fill="#ffd23d" strokeWidth="2" /><path d="M48.500 25v.1M51.500 25v.1" strokeWidth="2" />
        <path d="M29 45v24M71 45v24" stroke="#ffd23d" strokeWidth="3" strokeDasharray="0 6" />
        {eyes(50, 9, 3)}<path d="M35 51q6-7 12-1M65 51q-6-7-12-1M35 51l-5 2M65 51l5 2" fill="none" strokeWidth="2.800" />
        <path d={stern ? 'M35 42l11 3M65 42l-11 3' : 'M35 44q6 -4 11 -1M54 43q5 -3 11 1'} fill="none" strokeWidth="3" />
        <path d={happy ? 'M42 62q8 9 16 0-8 2-16 0z' : 'M44 64q6 -4 12 0-6 4-12 0z'} fill="#b3172f" strokeWidth="2" />
        {base('#3fa7b8')}
      </>
    ),
    sensenmann: (
      <>
        <path d="M87 87V16" stroke={INK} strokeWidth="7.500" /><path d="M87 87V16" stroke="#8a5a34" strokeWidth="3.500" /><path d="M90 17C76 5 58 5 44 15c16-3 30 0 43 10z" fill="#c4cedd" />
        <path d="M14 87c1-14 7-22 14-28h44c7 6 13 14 14 28z" fill="#2b2b3d" />
        <path d="M50 14c-20 0-30 16-29 36 0 14 6 24 13 30h32c7-6 13-16 13-30 1-20-9-36-29-36z" fill="#2b2b3d" />
        <path d="M50 24c-14 0-21 11-21 25 0 12 5 21 12 26h18c7-5 12-14 12-26 0-14-7-25-21-25z" fill="#11111c" />
        <path d="M50 28c-12 0-17 9-17 19 0 6 2 10 5 13v8c0 5 5 8 12 8s12-3 12-8v-8c3-3 5-7 5-13 0-10-5-19-17-19z" fill="#f5f1e6" />
        {happy ? <path d="M36 50q6-9 12 0M52 50q6-9 12 0" fill="none" strokeWidth="4" /> : <><ellipse cx="42" cy="48" rx="5.500" ry={stern ? 5 : 6.500} fill={INK} stroke="none" /><ellipse cx="58" cy="48" rx="5.500" ry={stern ? 5 : 6.500} fill={INK} stroke="none" /><path d="M43 47v.1M59 47v.1" stroke="#7fd4ff" strokeWidth="3.500" /></>}
        {stern && <path d="M35 40l11 4M65 40l-11 4" fill="none" strokeWidth="3" />}
        <path d="M50 54l-2.500 5h5z" fill={INK} strokeWidth="1.500" /><path d={happy ? 'M40 64q10 6 20 0M45 64v6M50 65v6M55 64v6' : 'M41 66h18M45 63v6M50 63v6M55 63v6'} fill="none" strokeWidth="2" />
        {base('#6e7391')}
      </>
    ),
  }
  return (
    <svg viewBox="0 0 100 100" className={`shrink-0 ${className}`} role="img" aria-label={`${name}, dein Coach`} stroke={INK} strokeWidth="2.600" strokeLinejoin="round" strokeLinecap="round">
      {art[id]}
    </svg>
  )
}
