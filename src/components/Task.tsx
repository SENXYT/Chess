import { useEffect, useRef, type ReactNode } from 'react'
import { colorName, type Color } from '../lib/chess'
import { PieceIcon } from './Board'
import { useAutoSpeak, useCoach } from './Coach'

/** Um wessen Figuren es geht: Farbe, Symbol und Worte zusammen, damit man es nicht verwechselt. */
export interface Side { color: Color; mine: boolean; text: string }

/** Nur eine Seite ist gefragt: Wer die andere antippt, bekommt das gesagt, statt dass es als Antwort zählt. */
export const pickSide = (color: Color, mine: boolean): Side => ({
  color, mine, text: mine ? `Tippe auf deine Figuren: ${colorName(color)}` : `Tippe auf die Figuren vom Gegner: ${colorName(color)}`,
})
export const moveSide = (color: Color): Side => ({ color, mine: true, text: `Du bist mit ${colorName(color)} am Zug` })
export const wrongSide = (asked: Side): string =>
  asked.mine ? `Diese Figur gehört dem Gegner. Gesucht sind nur deine Figuren (${colorName(asked.color)}).` : `Diese Figur gehört dir. Gesucht sind nur die Figuren vom Gegner (${colorName(asked.color)}).`

let lastSaid = ''
/** Die Aufgabe, groß und direkt unter dem Brett. Darunter stehen nur noch Antwort und Knöpfe. */
export function Task({ title, side, steady, flash, say, children }: { title: ReactNode; side?: Side; /** wechselt oft: Platz für zwei Zeilen freihalten, damit nichts springt */ steady?: boolean; /** steht kurz anstelle des Textes, der seinen Platz behält */ flash?: { tone: 'good' | 'warn'; text: string }; /** Das liest der Coach vor, aber nicht zweimal hintereinander dasselbe */ say?: string; children?: ReactNode }) {
  const coach = useCoach()
  const repeat = useRef(say === lastSaid)
  useEffect(() => { if (say) { lastSaid = say; repeat.current = false } }, [say])
  useAutoSpeak(say && !repeat.current ? coach : null, () => say ?? '')
  return (
    <section aria-label="Aufgabe">
      <h1 className={`text-[1.75rem] font-bold leading-[1.15] ${steady ? 'min-h-[2.3em]' : ''}`}>{title}</h1>
      {side && (
        <p className={`mt-3 flex items-center gap-2.5 text-lg leading-tight ${side.mine ? '' : 'text-bad'}`}>
          <span className="flex shrink-0 rounded-lg bg-bd"><PieceIcon type="n" color={side.color} /></span>
          {side.text}
        </p>
      )}
      {(flash || children) && (
        <div role="status" className="mt-3 grid leading-snug">
          {children && <div className={`col-start-1 row-start-1 text-muted ${flash ? 'invisible' : ''}`}>{children}</div>}
          {flash && <p className={`col-start-1 row-start-1 font-semibold ${flash.tone === 'good' ? 'text-good' : 'text-warn'}`}><span aria-hidden>{flash.tone === 'good' ? '✓' : '!'} </span>{flash.text}</p>}
        </div>
      )}
    </section>
  )
}
