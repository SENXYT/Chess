/** Ein Trainingstag beginnt um 4 Uhr Ortszeit – wer nach Mitternacht übt, ist noch „heute“. */
export const DAY_START_HOUR = 4

export function dayStart(now: number): number {
  const d = new Date(now)
  if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1)
  d.setHours(DAY_START_HOUR, 0, 0, 0)
  return d.getTime()
}

/** Beginn des Trainingstages n Tage später (rechnet über den Kalender, also sommerzeitfest). */
export function addDays(start: number, n: number): number {
  const d = new Date(start)
  d.setDate(d.getDate() + n)
  return d.getTime()
}

export function dayKey(now: number): string {
  const d = new Date(dayStart(now))
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function dayEnd(now: number): number {
  return addDays(dayStart(now), 1)
}

/** Älteste zuerst. Nach einem Abgleich zwischen zwei Geräten stehen Einträge nicht mehr in zeitlicher Reihenfolge in der Datenbank. */
export const byTime = <T extends { at: number }>(rows: T[]): T[] => [...rows].sort((a, b) => a.at - b.at)

export function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
}

/** Serie der Trainingstage bis heute; heute darf noch fehlen. */
export function streak(days: Iterable<string>, now: number): number {
  const set = new Set(days)
  let start = dayStart(now)
  if (!set.has(dayKey(start))) start = addDays(start, -1)
  let n = 0
  while (set.has(dayKey(start))) {
    n++
    start = addDays(start, -1)
  }
  return n
}
