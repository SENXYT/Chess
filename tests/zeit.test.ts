import { describe, expect, it } from 'vitest'
import { addDays, dayKey, dayStart, streak } from '../src/lib/time'
import { answerCard, dueCards, ensureCard, isSolid, newCard, schedule } from '../src/lib/srs'
import { TrainerDb } from '../src/lib/db'

const at = (s: string) => new Date(s).getTime()

describe('Trainingstag', () => {
  it('beginnt um 4 Uhr', () => {
    expect(dayKey(at('2026-03-10T03:59:00'))).toBe('2026-03-09')
    expect(dayKey(at('2026-03-10T04:00:00'))).toBe('2026-03-10')
  })
  it('bleibt über die Zeitumstellung bei 4 Uhr', () => {
    const start = dayStart(at('2026-03-28T12:00:00'))
    expect(new Date(addDays(start, 1)).getHours()).toBe(4)
    expect(dayKey(addDays(start, 2))).toBe('2026-03-30')
  })
  it('zählt die Serie, auch wenn heute noch nicht geübt wurde', () => {
    const now = at('2026-03-10T12:00:00')
    expect(streak(['2026-03-09', '2026-03-08', '2026-03-06'], now)).toBe(2)
    expect(streak(['2026-03-10', '2026-03-09'], now)).toBe(2)
    expect(streak(['2026-03-07'], now)).toBe(0)
  })
})

describe('Wiederholungsplanung', () => {
  const t0 = at('2026-03-10T21:30:00')
  const morning = (n: number) => addDays(dayStart(t0), n)

  it('bringt einen Fehler am nächsten Trainingstag zurück, schon ab dem Morgen', () => {
    const c = schedule(newCard('a', 'opening', {}, t0), 'again', t0)
    expect(c.due).toBe(morning(1))
    expect(new Date(c.due).getHours()).toBe(4)
  })
  it('Taktikaufgaben kommen nach drei Tagen und danach frühestens in einem Monat', () => {
    const c = schedule(newCard('a', 'puzzle', {}, t0), 'again', t0)
    expect(c.due).toBe(morning(3))
    const done = schedule(c, 'good', c.due + 1000)
    expect(done.due).toBeGreaterThanOrEqual(morning(33))
    expect(schedule(done, 'again', done.due + 1000).due).toBe(addDays(done.due, 3))
  })
  it('lässt die Abstände bei richtigen Antworten wachsen', () => {
    let c = newCard('a', 'opening', {}, t0)
    let now = t0
    const gaps: number[] = []
    for (let i = 0; i < 5; i++) {
      const before = dayStart(now)
      c = schedule(c, 'good', now)
      gaps.push(Math.round((c.due - before) / 86_400_000))
      now = c.due + 3_600_000 * 8
    }
    for (let i = 1; i < gaps.length; i++) expect(gaps[i]!).toBeGreaterThan(gaps[i - 1]!)
    expect(isSolid(c)).toBe(true)
  })
  it('wertet pro Tag nur die erste Antwort', () => {
    const wrong = schedule(newCard('a', 'opening', {}, t0), 'again', t0)
    expect(schedule(wrong, 'good', t0 + 600_000)).toEqual(wrong)
  })
  it('verkürzt den Abstand nach einem Fehler wieder', () => {
    let c = newCard('a', 'opening', {}, t0)
    let now = t0
    for (let i = 0; i < 4; i++) {
      c = schedule(c, 'good', now)
      now = c.due + 1000
    }
    const failed = schedule(c, 'again', now)
    expect(failed.due).toBe(addDays(dayStart(now), 1))
    expect(failed.fsrs.stability).toBeLessThan(c.fsrs.stability)
  })
  it('liefert Karten genau am Fälligkeitstag und übersteht erneutes Öffnen der Datenbank', async () => {
    const d = new TrainerDb('t1')
    await ensureCard('x', 'opening', {}, 'again', t0, d)
    expect(await dueCards(undefined, t0, d)).toHaveLength(0)
    expect(await dueCards(undefined, morning(1) - 1, d)).toHaveLength(0)
    d.close()
    const e = new TrainerDb('t1')
    expect(await dueCards(undefined, morning(1), e)).toHaveLength(1)
    expect(await dueCards(['puzzle'], morning(1), e)).toHaveLength(0)
    await answerCard('x', 'good', morning(1), e)
    expect(await dueCards(undefined, morning(1) + 1000, e)).toHaveLength(0)
  })
})
