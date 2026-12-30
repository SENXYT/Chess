import { db, type TrainerDb } from './db'
import { dayKey } from './time'

/** Zählt Übungszeit; lange Pausen (Handy weggelegt) werden auf 3 Minuten gekappt. */
export async function logTime(ms: number, now = Date.now(), d: TrainerDb = db): Promise<void> {
  const day = dayKey(now)
  await d.transaction('rw', d.days, async () => {
    const row = (await d.days.get(day)) ?? { day, seconds: 0, planDone: false }
    await d.days.put({ ...row, seconds: row.seconds + Math.min(180, Math.max(0, ms) / 1000) })
  })
}
/** `day` = Tag der Einheit. Wer nach 4 Uhr fertig wird, hat trotzdem den alten Tag geschafft. */
export async function markPlanDone(day = dayKey(Date.now()), d: TrainerDb = db): Promise<void> {
  const row = (await d.days.get(day)) ?? { day, seconds: 0, planDone: false }
  await d.days.put({ ...row, planDone: true })
}
export const MIN_SECONDS = 60
