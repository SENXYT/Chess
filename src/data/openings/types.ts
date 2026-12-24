import type { Color } from '../../lib/chess'

export interface LineDef {
  id: string
  name: string
  /** haupt = Kernvarianten · strafe = typische Fehler ausnutzen · anti = andere Antworten des Gegners */
  section: 'haupt' | 'strafe' | 'anti'
  /** Ein Satz: Wann kommt diese Variante aufs Brett? */
  when: string
  /** SAN mit Erklärungen in geschweiften Klammern. Eine Erklärung genügt einmal je Stellung und Zug. */
  moves: string
  /** Bewusstes Bauernopfer: Das Prüfskript erlaubt hier eine etwas schlechtere Bewertung. */
  gambit?: boolean
}

export interface OpeningDef {
  id: string
  name: string
  color: Color
  /** start = ohne eigene Auswahl wird damit begonnen */
  group: 'start' | 'spaeter'
  /** Zugfolge zum Erkennen, in deutscher Notation */
  short: string
  idea: string
  myPlans: string[]
  theirPlans: string[]
  structure: { fen: string; text: string }
  traps: { title: string; text: string; moves: string }[]
  /** Reihenfolge = Reihenfolge der Freischaltung */
  lines: LineDef[]
}
