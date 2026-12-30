import { themeOf } from '../data/themes'
import type { Attempt, GameRow } from './db'
import { mean } from './eval'
import { expected } from './rating'
import { byTime } from './time'

export interface Weakness {
  key: string
  kind: 'motif' | 'phase'
  title: string
  /** Begründung mit echten Zahlen */
  why: string
  severity: number
  to: string
}

export const MIN_TRIES = 8
export const MIN_GAMES = 5
/** Motive, die sich sinnvoll einzeln üben lassen */
const TRAINABLE = ['hangingPiece', 'mateIn1', 'fork', 'pin', 'skewer', 'mateIn2', 'discoveredAttack', 'backRankMate', 'mateIn3', 'mateIn4', 'trappedPiece', 'deflection', 'attraction', 'capturingDefender', 'defensiveMove', 'advancedPawn', 'promotion', 'doubleCheck']

const GAME_TEXT: Record<string, string> = {
  hangingPiece: 'eine Figur ungeschützt stehen lassen oder eine freie Figur nicht geschlagen',
  mateIn1: 'ein Matt in einem Zug übersehen oder zugelassen',
  fork: 'eine Gabel übersehen',
  pin: 'eine Fesselung übersehen',
  skewer: 'einen Spieß übersehen',
  mateIn2: 'ein Matt in zwei Zügen übersehen',
  discoveredAttack: 'einen Abzug übersehen',
  backRankMate: 'die Grundreihe nicht geschützt oder nicht ausgenutzt',
}

export function analysedGames(games: GameRow[], n = 10): GameRow[] {
  return games.filter((g) => g.state === 'done' && g.report).sort((a, b) => b.at - a.at).slice(0, n)
}

/** Alle erkannten Schwächen, größte zuerst. Leer, solange zu wenig Daten da sind. */
export function findWeaknesses(attempts: Attempt[], games: GameRow[], rating: number): Weakness[] {
  const recent = byTime(attempts.filter((a) => a.mode !== 'timed' && a.mode !== 'review' && a.mode !== 'hanging'))
  const last = analysedGames(games)
  const out: Weakness[] = []
  for (const key of TRAINABLE) {
    const theme = themeOf(key)!
    const rows = recent.filter((a) => a.themes.includes(key)).slice(-40)
    let severity = 0
    let why = ''
    if (rows.length >= MIN_TRIES) {
      const hits = rows.filter((r) => r.correct && r.hints === 0).length
      const exp = mean(rows.map((r) => expected(rating, r.rating)))
      const gap = exp - hits / rows.length
      if (gap > 0.05) {
        severity = gap
        why = `Du hast ${hits} von ${rows.length} Aufgaben mit diesem Motiv gelöst. Bei deiner Stärke wären etwa ${Math.round(exp * rows.length)} zu erwarten.`
      }
    }
    if (last.length >= MIN_GAMES && GAME_TEXT[key]) {
      const n = last.filter((g) => g.report!.moments.some((m) => m.motifs.includes(key))).length
      if (n >= 2) {
        const share = n / last.length
        // Fehler in echten Partien wiegen schwerer als Aufgaben.
        if (share >= severity) why = `Du hast in ${n} der letzten ${last.length} Partien ${GAME_TEXT[key]}.`
        severity += share
      }
    }
    if (severity > 0) out.push({ key, kind: 'motif', title: theme.name, why, severity, to: `/taktik/ueben?motiv=${key}` })
  }
  if (last.length >= MIN_GAMES) {
    const phase = (p: 'opening' | 'middlegame' | 'endgame') => last.map((g) => g.report!.phaseAccuracy[p]).filter((x): x is number => x !== null)
    const op = phase('opening'), mid = phase('middlegame'), end = phase('endgame')
    if (end.length >= 4 && mid.length >= 4 && mean(end) < mean(mid) - 10)
      out.push({ key: 'phase:endgame', kind: 'phase', title: 'Endspiel', why: `Im Endspiel spielst du mit ${Math.round(mean(end))} % Genauigkeit, im Mittelspiel mit ${Math.round(mean(mid))} %.`, severity: (mean(mid) - mean(end)) / 100, to: '/endspiele' })
    if (op.length >= 4 && mid.length >= 4 && mean(op) < mean(mid) - 5)
      out.push({ key: 'phase:opening', kind: 'phase', title: 'Eröffnung', why: `In der Eröffnung spielst du mit ${Math.round(mean(op))} % Genauigkeit, im Mittelspiel mit ${Math.round(mean(mid))} %.`, severity: (mean(mid) - mean(op)) / 100 + 0.05, to: '/eroeffnungen' })
  }
  return out.sort((a, b) => b.severity - a.severity)
}

export function enoughData(attempts: Attempt[], games: GameRow[]): boolean {
  return attempts.length >= 30 || analysedGames(games).length >= MIN_GAMES
}
