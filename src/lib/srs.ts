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

/** Wertet eine Antwort. Weitere Antworten am selben Trainingstag ändern die Planung nicht. */
export function schedule(card: SrsCard, answer: Answer, now: number): SrsCard {
  const today = dayKey(now)
  if (card.lastDay === today) return card
  const next = scheduler.next(card.fsrs, new Date(now), GRADE[answer]).card
  // Nach einem Fehler immer morgen wieder.
  const days = answer === 'again' ? 1 : Math.max(1, Math.round(next.scheduled_days))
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

/** So viele eigene Fehler kommen pro Tag neu dazu. Der Rest wartet, ohne als Rückstand zu zählen. */
export const NEW_MISTAKES = 5
const isNew = (c: SrsCard) => c.kind === 'mistake' && !c.lastDay
const cost = (c: SrsCard) => (c.mistake?.drop ? c.mistake.drop[0] - c.mistake.drop[1] : 0)

/** Alle Karten, die heute (bis zum Ende des Trainingstages) dran sind. Älteste zuerst. */
export async function dueCards(kinds?: CardKind[], now = Date.now(), d: TrainerDb = db): Promise<SrsCard[]> {
  const today = dayKey(now)
  const cards = await d.cards.where('due').below(dayEnd(now)).sortBy('due')
  const due = cards.filter((c) => c.lastDay !== today && (!kinds || kinds.includes(c.kind)))
  const fresh = due.filter(isNew)
  if (!fresh.length) return due
  // Heute schon begonnene zählen mit, sonst käme nach jeder Runde Nachschub.
  const begun = await d.cards.where('kind').equals('mistake').filter((c) => c.lastDay === today && c.fsrs.reps === 1).count()
  fresh.sort((a, b) => cost(b) - cost(a) || b.createdAt - a.createdAt)
  return [...due.filter((c) => !isNew(c)), ...fresh.slice(0, Math.max(0, NEW_MISTAKES - begun))]
}

/** Nummern der eigenen Fehler, die noch nie geübt wurden und auch heute nicht dran sind */
export async function waitingMistakes(now = Date.now(), d: TrainerDb = db): Promise<string[]> {
  const today = new Set((await dueCards(['mistake'], now, d)).map((c) => c.id))
  return (await d.cards.where('kind').equals('mistake').filter((c) => isNew(c) && !today.has(c.id)).primaryKeys()) as string[]
}

/** „Sitzt“ = FSRS erwartet, dass die Stellung mindestens etwa eine Woche im Kopf bleibt. */
export const isSolid = (c: SrsCard) => c.fsrs.stability >= 7 && c.fsrs.reps >= 2
