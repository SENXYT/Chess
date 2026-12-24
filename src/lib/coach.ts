import { COACHES, type CoachId, type Say } from '../data/coaches'
import { colorName, type Color, type Move } from './chess'
import type { GameReport, GameRow, MoveClass } from './db'
import { forColor, scoreOf, winPercent } from './eval'
import { moveWords } from './words'

export type { CoachId, Say } from '../data/coaches'
export type Mood = 'normal' | 'froh' | 'ernst'

/** Frühere Trainer, die noch in gespeicherten Einstellungen stehen können */
const FORMER: Record<string, CoachId> = { frieda: 'merlin', konrad: 'kleopatra', jojo: 'loki', mulan: 'medusa', herzkoenigin: 'kleopatra', grinsekatze: 'loki' }
export const coachById = (id: string) => COACHES.find((c) => c.id === (FORMER[id] ?? id)) ?? COACHES[0]!

/** Gleicher `seed` = gleicher Spruch. So springt der Text beim Neuzeichnen nicht. */
export function say(id: CoachId, key: Say, seed: string | number): string {
  let h = 7
  for (const ch of `${key}${seed}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const l = coachById(id).lines[key]
  return l[((h ^ (h >>> 13)) >>> 0) % l.length]!
}

/** Kommentar zu einem Zug in der Partie. Unauffällige Züge bekommen keinen. */
export function sayMove(cls: MoveClass, mine: boolean): Say | null {
  if (cls === 'brilliant' || cls === 'great') return mine ? 'glanz' : null
  if (cls === 'blunder') return mine ? 'patzer' : 'geschenk'
  if (cls === 'mistake' || cls === 'miss') return mine ? 'fehler' : null
  return null
}

export interface Story { result: 'gewonnen' | 'verloren' | 'remis' | null; facts: string[]; /** wichtigster Zug (Index) */ key: number | null }

export const resultOf = (g: Pick<GameRow, 'result' | 'myColor'>): Story['result'] =>
  g.result === '*' ? null : g.result === '1/2-1/2' ? 'remis' : (g.result === '1-0') === (g.myColor === 'w') ? 'gewonnen' : 'verloren'

/** Kurze Geschichte der Partie, nur aus den gespeicherten Bewertungen. */
export function gameStory(g: Pick<GameRow, 'myColor' | 'result' | 'evals'> & { report: GameReport }, moves: Move[]): Story {
  const me: Color = g.myColor
  const r = g.report
  const wins = g.evals.map((e) => winPercent(forColor(scoreOf(e), me)))
  const result = resultOf(g)
  const no = (ply: number) => moves[ply]!.before.split(' ')[5]
  const facts: string[] = []
  // Verlauf: Vorsprung verspielt, Rückstand gedreht?
  const peak = Math.max(...wins), low = Math.min(...wins)
  if (result === 'verloren' && peak >= 75) facts.push(`Du standest zwischendurch schon klar besser (${Math.round(peak)} % Gewinnchance).`)
  else if (result === 'gewonnen' && low <= 25) facts.push(`Du lagst zwischendurch schon deutlich hinten (${Math.round(low)} % Gewinnchance) und hast es noch gedreht.`)
  else if (result === 'gewonnen' && low >= 40) facts.push('Du warst in der ganzen Partie nie in ernster Gefahr.')
  const worst = r.moments.reduce<(typeof r.moments)[number] | null>((a, m) => (!a || r.losses[m.ply]! > r.losses[a.ply]! ? m : a), null)
  if (worst) {
    const a = Math.round(wins[worst.ply]!), b = Math.round(wins[worst.ply + 1] ?? wins[worst.ply]!)
    const flipped = a >= 50 && b < 45
    facts.push(`${flipped ? 'Gekippt ist die Partie' : 'Dein teuerster Zug kam'} in Zug ${no(worst.ply)}: ${moveWords(moves[worst.ply]!)}. Deine Gewinnchance fiel von ${a} % auf ${b} %.`)
  } else facts.push(`Du hast ${r.inaccuracies ? 'keinen schweren Fehler' : 'keinen einzigen Fehler'} gemacht.`)
  return { result, facts, key: worst?.ply ?? null }
}

export const outcomeText = (s: Story['result'], me: Color) => (s === null ? `Partie mit ${colorName(me)}` : `${{ gewonnen: 'Gewonnen', verloren: 'Verloren', remis: 'Remis' }[s]} mit ${colorName(me)}`)
