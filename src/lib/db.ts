import Dexie, { type Table } from 'dexie'
import type { Card } from 'ts-fsrs'
import type { Color } from './chess'

export type CardKind = 'opening' | 'puzzle' | 'mistake' | 'endgame'

/** Eine Wiederholungskarte. `due` liegt immer auf dem Beginn eines Trainingstages. */
export interface SrsCard {
  id: string
  kind: CardKind
  due: number
  fsrs: Card
  /** Trainingstag der letzten gewerteten Antwort – pro Tag zählt nur die erste. */
  lastDay: string
  createdAt: number
  puzzle?: Puzzle
  opening?: { color: Color; openingId: string; key: string; san: string }
  mistake?: MistakeData
  endgameId?: string
}

export interface Puzzle {
  id: string
  fen: string
  moves: string[]
  rating: number
  themes: string[]
  openings: string[]
}

export interface MistakeData {
  gameId: string
  ply: number
  fen: string
  played: string
  best: string
  bestLine: string[]
  /** Züge, die ebenfalls als richtig gelten */
  accepted: string[]
  explanation: string[]
  motifs: string[]
  label: string
  /** Was nach dem gespielten Zug passierte, beginnend mit der Antwort des Gegners */
  replyLine?: string[]
  /** Gewinnchance vor und nach dem Zug in Prozent */
  drop?: [number, number]
}

export type AttemptMode = 'mixed' | 'theme' | 'weakness' | 'timed' | 'review' | 'placement' | 'opening' | 'hanging' | 'check'

export interface Attempt {
  id?: number
  at: number
  puzzleId: string
  rating: number
  themes: string[]
  correct: boolean
  hints: number
  ms: number
  mode: AttemptMode
}

export interface RatingPoint { id?: number; at: number; rating: number; rd: number }

export interface PlyEval {
  /** Bewertung der Stellung VOR dem Zug aus Sicht von Weiß */
  cp: number | null
  mate: number | null
  best: string | null
  pv: string[]
  alts: { move: string; cp: number | null; mate: number | null }[]
}

export type AnalysisState = 'pending' | 'running' | 'done'

export interface GameRow {
  id: string
  source: 'lichess' | 'chesscom' | 'pgn' | 'computer'
  url?: string
  at: number
  addedAt: number
  white: string
  black: string
  whiteElo?: number
  blackElo?: number
  myColor: Color
  result: '1-0' | '0-1' | '1/2-1/2' | '*'
  timeClass?: string
  startFen?: string
  /** SAN, englisch */
  moves: string[]
  eco?: string
  openingName?: string
  state: AnalysisState
  evals: PlyEval[]
  report?: GameReport
  /** Genauigkeit von Chess.com selbst, sobald die Partie dort ausgewertet wurde. Lesen über `gameAccuracy`. */
  chesscomAccuracy?: { w: number; b: number }
  /** Wann die Partie zuletzt mit dem Coach durchgegangen wurde */
  reviewedAt?: number
}

export type MoveClass = 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book' | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'

export interface GameReport {
  classes: MoveClass[]
  losses: number[]
  /** meine Genauigkeit nach Chess.com-Art */
  accuracy: number
  /** Genauigkeit des Gegners und die Werte nach Lichess-Art (seit Fassung 2) */
  opponentAccuracy?: number | null
  lichess?: { mine: number | null; opponent: number | null }
  /** Fassung der Auswertung. Ältere werden beim Start aus den gespeicherten Bewertungen neu gebaut. */
  v?: number
  /** Wertung, nach der die Zugarten bestimmt sind, und geschätzte Elo in dieser Partie (seit Fassung 5) */
  level?: number
  elo?: { mine: number | null; opponent: number | null }
  phaseAccuracy: { opening: number | null; middlegame: number | null; endgame: number | null }
  blunders: number
  mistakes: number
  inaccuracies: number
  /** nur meine Fehler, Patzer und verpassten Chancen */
  moments: { ply: number; cls: MoveClass; motifs: string[]; text: string[] }[]
  leftBookAt: number | null
  bookExpected: string[]
  openingId: string | null
}

export interface LineState {
  id: string
  unlocked: boolean
  learnedAt?: number
  /** vom Nutzer als „kann ich schon“ markiert, seit wann */
  knownAt?: number
}

export interface UserLine {
  id: string
  openingId: string
  color: Color
  name: string
  moves: { san: string; why?: string }[]
  createdAt: number
  /** true = ersetzt die mitgelieferte Variante mit derselben id */
  override: boolean
  hidden?: boolean
}

/** lernen = kommt ins Training · kann = kennt der Nutzer schon · aus = gerade nicht */
export type OpeningMode = 'lernen' | 'kann' | 'aus'
export interface OpeningState { id: string; /** frühere Fassung ohne `mode` */ unlocked: boolean; mode?: OpeningMode; at?: number }

export interface OpeningResult { id?: number; at: number; openingId: string; correct: number; total: number; mode: 'drill' | 'real'; outcome?: 'win' | 'loss' | 'draw' }

export interface DayRow { day: string; seconds: number; planDone: boolean }

export interface SessionRow { day: string; plan: unknown; done: string[]; createdAt: number }

export interface EndgameResult { id?: number; at: number; endgameId: string; success: boolean }

export interface Kv { key: string; value: unknown }

/** Merkzettel für den Abgleich mit dem Konto: Fingerabdruck jedes Datensatzes beim letzten Abgleich. Nur für dieses Gerät. */
export interface SyncRow {
  id: string
  h?: string
  /** 1 = im Konto noch ungepackt, einmal neu senden */
  p?: 1
  /** nur bei den Einstellungen: ihr Inhalt beim letzten Abgleich, um zu sehen, was sich seitdem geändert hat */
  v?: unknown
  uid?: string
  rev?: number
  fmt?: number
}

export class TrainerDb extends Dexie {
  kv!: Table<Kv, string>
  cards!: Table<SrsCard, string>
  attempts!: Table<Attempt, number>
  ratings!: Table<RatingPoint, number>
  games!: Table<GameRow, string>
  lineStates!: Table<LineState, string>
  userLines!: Table<UserLine, string>
  openingStates!: Table<OpeningState, string>
  openingResults!: Table<OpeningResult, number>
  days!: Table<DayRow, string>
  sessions!: Table<SessionRow, string>
  endgameResults!: Table<EndgameResult, number>
  sync!: Table<SyncRow, string>

  constructor(name = 'schach-trainer') {
    super(name)
    this.version(1).stores({
      kv: 'key',
      cards: 'id, due, kind, [kind+due]',
      attempts: '++id, at, puzzleId, mode',
      ratings: '++id, at',
      games: 'id, at, state, source',
      lineStates: 'id',
      userLines: 'id, openingId',
      openingStates: 'id',
      openingResults: '++id, at, openingId',
      days: 'day',
      sessions: 'day',
      endgameResults: '++id, at, endgameId',
    })
    this.version(2).stores({ sync: 'id' })
  }
}

/** Alles außer dem Merkzettel für den Abgleich */
export const dataTables = (d: TrainerDb) => d.tables.filter((t) => t.name !== 'sync')

export const db = new TrainerDb()
