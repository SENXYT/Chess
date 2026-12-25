import { COACHES, type CoachId, type Say } from '../data/coaches'
import { colorName, type Color, type Move } from './chess'
import type { GameReport, GameRow, MoveClass } from './db'
import { forColor, scoreOf, winPercent } from './eval'
import { moveWords } from './words'

export type { CoachId, Say } from '../data/coaches'
export type Mood = 'normal' | 'froh' | 'ernst'

/** Frühere Trainer, die noch in gespeicherten Einstellungen stehen können */
const FORMER: Record<string, CoachId> = { frieda: 'merlin', konrad: 'hook', jojo: 'loki', mulan: 'robin', herzkoenigin: 'hook', grinsekatze: 'loki', zeus: 'thor', medusa: 'loki', kleopatra: 'sherlock' }
export const coachById = (id: string) => COACHES.find((c) => c.id === (FORMER[id] ?? id)) ?? COACHES[0]!

/** Gleicher `seed` = gleicher Spruch, für Begrüßung und Zusammenfassungen. Fortlaufende Zahlen gehen die Sprüche der Reihe nach durch. */
export function say(id: CoachId, key: Say, seed: string | number): string {
  if (typeof seed === 'number') { const l = coachById(id).lines[key]; return l[seed % l.length]! }
  let h = 7
  for (const ch of `${key}${seed}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  const l = coachById(id).lines[key]
  return l[((h ^ (h >>> 13)) >>> 0) % l.length]!
}

/**
 * Wählt so, dass sich nichts bald wiederholt: Zur Wahl steht nur die Hälfte, die am längsten nicht dran war.
 * `used` ist die Reihenfolge der letzten Verwendungen (neueste zuletzt) und wird fortgeschrieben.
 */
export function pickFresh(options: readonly string[], used: string[], rnd: () => number = Math.random): string {
  const byAge = [...options].sort((a, b) => used.lastIndexOf(a) - used.lastIndexOf(b))
  // Noch nie Gesagtes zuerst, sonst die ältere Hälfte
  const fresh = byAge.filter((x) => !used.includes(x))
  const pool = fresh.length ? fresh : byAge.slice(0, Math.max(1, Math.floor(options.length / 2)))
  const x = pool[Math.floor(rnd() * pool.length)]!
  const at = used.indexOf(x)
  if (at >= 0) used.splice(at, 1)
  used.push(x)
  return x
}
const MEMORY = 'coach:zuletzt'
/** Zuletzt Gesagtes je Coach. Bleibt auf dem Gerät, damit auch die nächste Runde anders klingt. */
let memory: Record<string, string[]> | null = null
export function fresh(id: CoachId, options: readonly string[]): string {
  if (options.length < 2) return options[0]!
  try { memory ??= JSON.parse(localStorage.getItem(MEMORY) ?? '{}') as Record<string, string[]> } catch { memory ??= {} }
  const used = (memory[id] ??= [])
  const x = pickFresh(options, used)
  if (used.length > 400) used.splice(0, used.length - 400)
  try { localStorage.setItem(MEMORY, JSON.stringify(memory)) } catch { /* dann eben nur bis zum Schließen */ }
  return x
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
