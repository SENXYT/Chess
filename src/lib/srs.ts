import { createEmptyCard, fsrs, Rating, type Grade } from 'ts-fsrs'
import { db, type CardKind, type SrsCard, type TrainerDb } from './db'
import { addDays, dayEnd, dayKey, dayStart } from './time'

/**
 * Wiederholungsplanung in ganzen Tagen: Die Wiederholung in derselben Einheit regelt die Übung selbst,
 * FSRS bestimmt nur, an welchem Tag die Karte wiederkommt.
 */
const scheduler = fsrs({
  request_retention: 0.9,
  maximum_interval: 365,
  enable_fuzz: false,
  enable_short_term: false,
})

export type Answer = 'again' | 'hard' | 'good' | 'easy'
const GRADE: Record<Answer, Grade> = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy }

type Payload = Pick<SrsCard, 'puzzle' | 'opening' | 'mistake' | 'endgameId'>

export function newCard(id: string, kind: CardKind, payload: Payload, now: number): SrsCard {
  return { id, kind, due: dayStart(now), fsrs: createEmptyCard(new Date(now)), lastDay: '', createdAt: now, ...payload }
}

/**
 * Taktikaufgaben gibt es genug, deshalb kommen nicht gelöste seltener zurück als Eröffnungszüge:
 * nach einem Fehler in drei Tagen, einmal richtig wiederholt frühestens nach einem Monat.
 */
const PUZZLE_DAYS: Record<Answer, number> = { again: 3, hard: 10, good: 30, easy: 30 }

/** Wertet eine Antwort. Weitere Antworten am selben Trainingstag ändern die Planung nicht, nur ein Fehler holt die Karte früher zurück. */
export function schedule(card: SrsCard, answer: Answer, now: number): SrsCard {
  const today = dayKey(now)
  // Nach einem Fehler immer gleich wieder: morgen, Taktikaufgaben in drei Tagen.
  const least = card.kind === 'puzzle' ? PUZZLE_DAYS[answer] : 1
  if (card.lastDay === today) return answer === 'again' ? { ...card, due: Math.min(card.due, addDays(dayStart(now), least)) } : card
  const next = scheduler.next(card.fsrs, new Date(now), GRADE[answer]).card
  const days = answer === 'again' ? least : Math.max(least, Math.round(next.scheduled_days))
  return { ...card, fsrs: next, due: addDays(dayStart(now), days), lastDay: today }
}

export async function answerCard(id: string, answer: Answer, now = Date.now(), d: TrainerDb = db): Promise<SrsCard | undefined> {
  return d.transaction('rw', d.cards, async () => {
    const card = await d.cards.get(id)
    if (!card) return undefined
    const next = schedule(card, answer, now)
    await d.cards.put(next)
    return next
  })
}

/** Legt eine Karte an, falls es sie noch nicht gibt. Mit `answer` wird sie sofort gewertet. */
export async function ensureCard(id: string, kind: CardKind, payload: Payload, answer?: Answer, now = Date.now(), d: TrainerDb = db): Promise<SrsCard> {
  return d.transaction('rw', d.cards, async () => {
    let card = (await d.cards.get(id)) ?? newCard(id, kind, payload, now)
    if (answer) card = schedule(card, answer, now)
    await d.cards.put(card)
    return card
  })
}

const isNew = (c: SrsCard) => c.kind === 'mistake' && !c.lastDay
/** Verlorene Gewinnchance in Prozentpunkten */
const cost = (c: SrsCard) => (c.mistake?.drop ? c.mistake.drop[0] - c.mistake.drop[1] : 0)

/** Alle Karten, die heute (bis zum Ende des Trainingstages) dran sind: erst Wiederholungen, dann neue eigene Fehler, die teuersten zuerst. */
export async function dueCards(kinds?: CardKind[], now = Date.now(), d: TrainerDb = db): Promise<SrsCard[]> {
  const today = dayKey(now)
  const cards = await d.cards.where('due').below(dayEnd(now)).sortBy('due')
  const due = cards.filter((c) => c.lastDay !== today && (!kinds || kinds.includes(c.kind)))
  return [...due.filter((c) => !isNew(c)), ...due.filter(isNew).sort((a, b) => cost(b) - cost(a) || b.createdAt - a.createdAt)]
}

/** Gruppen zum Aufräumen der eigenen Fehler. „Klein“ = kein Patzer (weniger als 20 Punkte Gewinnchance verloren). */
export function mistakeGroups(cards: SrsCard[], now: number): { klein: string[]; alt: string[]; alle: string[] } {
  const ids = (f: (c: SrsCard) => boolean) => cards.filter(f).map((c) => c.id)
  return { klein: ids((c) => !!c.mistake?.drop && cost(c) < 20), alt: ids((c) => c.createdAt < now - 30 * 86_400_000), alle: ids(() => true) }
}

/** „Sitzt“ = FSRS erwartet, dass die Stellung mindestens etwa eine Woche im Kopf bleibt. */
export const isSolid = (c: SrsCard) => c.fsrs.stability >= 7 && c.fsrs.reps >= 2
