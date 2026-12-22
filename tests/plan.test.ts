import { describe, expect, it } from 'vitest'
import { buildPlan, type PlanInput } from '../src/lib/plan'
import { estimateRating, nextTarget } from '../src/lib/placement'

const base: PlanInput = {
  minutes: 20, dayIndex: 0, round: 0, due: { puzzle: 0, opening: 0, mistake: 0, endgame: [] }, weaknesses: [], stage: 0, stageStat: { hits: 0, tries: 0 },
  newLine: { openingId: 'schottisch', openingName: 'Schottisch', lineId: 'sco-1', lineName: 'Hauptweg', isFirst: true }, endgame: { id: 'dame-matt:0', name: 'Matt mit der Dame' }, games: { analysed: 0, blunders: 0 },
}
const sum = (p: ReturnType<typeof buildPlan>) => p.blocks.reduce((n, b) => n + b.minutes, 0)

describe('Tagesplan', () => {
  it('hält die gewünschte Zeit ungefähr ein – mit und ohne fällige Karten', () => {
    for (const minutes of [10, 20, 40, 60] as const)
      for (const dayIndex of [0, 1])
        for (const due of [base.due, { puzzle: 40, opening: 60, mistake: 20, endgame: ['dame-matt:0'] }, { puzzle: 3, opening: 8, mistake: 2, endgame: [] }]) {
          const p = buildPlan({ ...base, minutes, dayIndex, due })
          expect(sum(p), `${minutes} Min., Tag ${dayIndex}, ${JSON.stringify(due)}`).toBeGreaterThanOrEqual(minutes * 0.7)
          expect(sum(p)).toBeLessThanOrEqual(minutes * 1.35)
        }
  })
  it('beginnt mit Fälligem und nennt die echten Zahlen', () => {
    const p = buildPlan({ ...base, due: { puzzle: 4, opening: 9, mistake: 1, endgame: [] } })
    expect(p.blocks.slice(0, 3).map((b) => b.kind)).toEqual(['puzzle-review', 'opening-review', 'mistake-review'])
    expect(p.blocks[0]!.why).toContain('4 Aufgaben')
    expect(p.blocks[2]!.why).toContain('Eine Stellung')
    expect(p.blocks.every((b) => b.why.length > 10)).toBe(true)
  })
  it('etwa die Hälfte der Zeit ist Taktik', () => {
    const p = buildPlan({ ...base, minutes: 40, due: { puzzle: 6, opening: 20, mistake: 4, endgame: [] } })
    const t = p.blocks.filter((b) => ['puzzle-review', 'tactics', 'check', 'hanging'].includes(b.kind)).reduce((n, b) => n + b.minutes, 0)
    expect(t / sum(p)).toBeGreaterThan(0.4)
    expect(t / sum(p)).toBeLessThan(0.65)
  })
  it('übt die größte Schwäche mit ihrer Begründung', () => {
    const p = buildPlan({ ...base, weaknesses: [{ key: 'fork', kind: 'motif', title: 'Gabel', why: 'Du hast in 4 der letzten 10 Partien eine Gabel übersehen.', severity: 1, to: '' }] })
    const t = p.blocks.find((b) => b.kind === 'tactics')!
    expect(t.themes).toEqual(['fork'])
    expect(t.why).toContain('4 der letzten 10')
  })
  it('lernt nichts Neues, solange viele Eröffnungszüge fällig sind', () => {
    expect(buildPlan({ ...base, due: { ...base.due, opening: 40 } }).blocks.some((b) => b.kind === 'opening-new')).toBe(false)
  })
  it('kommt ohne neue Varianten und Endspiele aus; keine doppelten Blöcke', () => {
    const p = buildPlan({ ...base, newLine: null, endgame: null, stage: 7 })
    expect(p.blocks.length).toBeGreaterThan(0)
    expect(new Set(p.blocks.map((b) => b.id)).size).toBe(p.blocks.length)
  })
})

describe('Einstufung', () => {
  it('beginnt sehr leicht und steigert sich', () => {
    expect(nextTarget([])).toBe(400)
    expect(nextTarget([{ rating: 400, correct: true }])).toBe(480)
    expect(nextTarget([{ rating: 400, correct: false }])).toBe(400)
  })
  it('schätzt starke Spieler höher als schwache', () => {
    const run = (skill: number) => {
      const a: { rating: number; correct: boolean }[] = []
      for (let i = 0; i < 15; i++) { const rating = nextTarget(a); a.push({ rating, correct: rating <= skill }) }
      return estimateRating(500, a)
    }
    expect(run(500).rating).toBeGreaterThan(400)
    expect(run(500).rating).toBeLessThan(700)
    expect(run(1000).rating).toBeGreaterThan(run(500).rating + 150)
    expect(run(500).rd).toBeLessThan(200)
  })
})
