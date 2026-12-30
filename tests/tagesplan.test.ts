import { beforeEach, describe, expect, it, vi } from 'vitest'
import { whyHanging } from '../src/components/HangingDrill'
import { uciOf, tryMove } from '../src/lib/chess'
import { db, type Attempt } from '../src/lib/db'
import { engine } from '../src/lib/engine'
import { judgeMove } from '../src/lib/judge'
import { buildPlan } from '../src/lib/plan'
import { finishBlock, isComplete, loadSession, startSession } from '../src/lib/session'
import { dayKey } from '../src/lib/time'
import { findWeaknesses } from '../src/lib/weakness'

beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

describe('Üben und Tagesplan', () => {
  it('Die Dame einzustellen ist nie „gut“, auch wenn die Partie schon verloren ist', async () => {
    const fen = '6k1/4qppp/8/8/8/8/5PPP/QRR3K1 b - - 0 1', m = tryMove(fen, 'Qe1+')!
    const line = (cp: number, pv: string[]) => ({ best: pv[0]!, lines: [{ cp, mate: null, depth: 20, pv }] })
    const spy = vi.spyOn(engine, 'analyse').mockImplementation(async (j) => (j.fen === fen ? line(-900, ['h7h6', 'c1c8']) : line(1500, ['c1e1', 'h7h6'])))
    expect(uciOf(m)).toBe('e7e1')
    const v = await judgeMove(fen, m)
    expect(v.loss).toBeLessThan(5)
    expect(v.good).toBe(false)
    spy.mockRestore()
  })
  it('Hängende Figuren: Wer nicht schlagen darf, zählt nicht als Angreifer', () => {
    // Der Bauer g6 ist durch die Dame auf g4 gefesselt, er greift den Springer nicht wirklich an
    expect(whyHanging('6k1/1pb4p/p3qpp1/4pN2/6Q1/1P2P3/P5P1/7K b - - 0 38', 'f5', 'b')).not.toMatch(/Bauer greift an/)
    expect(whyHanging('r1bq1rk1/5ppp/2p2b2/p2pp3/4Q3/2PBB3/P1P2PPP/R4RK1 w - - 0 15', 'h7', 'w')).not.toMatch(/1 Angreifer gegen 1/)
  })
  it('Das Antippen hängender Figuren zählt nicht als gelöste Aufgabe', () => {
    const a = (mode: Attempt['mode'], correct: boolean, i: number) => ({ id: i, at: i, puzzleId: `p${i}`, rating: 600, themes: ['hangingPiece'], correct, hints: 0, ms: 1, mode })
    const bad = Array.from({ length: 20 }, (_, i) => a('mixed', i < 4, i)), taps = Array.from({ length: 30 }, (_, i) => a('hanging', true, 100 + i))
    const find = (l: Attempt[]) => findWeaknesses(l, [], 600).find((w) => w.key === 'hangingPiece')?.why
    expect(find([...bad, ...taps])).toBe(find(bad))
    expect(find(bad)).toContain('4 von 20')
  })
  it('Wer nach 4 Uhr fertig wird, hat den Tag geschafft, an dem er angefangen hat', async () => {
    const start = new Date(2026, 9, 5, 22).getTime(), s = await startSession(start)
    for (const b of s.plan.blocks) await finishBlock(s.day, b.id)
    expect((await db.days.toArray()).map((d) => [d.day, d.planDone])).toEqual([[dayKey(start), true]])
  })
  it('Wer alles auslässt, hat den Tag nicht geschafft. Ein geübter Block genügt', async () => {
    const t = new Date(2026, 9, 6, 12).getTime(), s = await startSession(t)
    for (const b of s.plan.blocks) await finishBlock(s.day, b.id, true)
    expect(isComplete((await loadSession(t))!)).toBe(true)
    expect(await db.days.get(s.day)).toBeUndefined()
    const s2 = await startSession(t)
    for (const [i, b] of s2.plan.blocks.entries()) await finishBlock(s2.day, b.id, i > 0)
    expect((await db.days.get(s.day))!.planDone).toBe(true)
  })
  it('An kurzen Tagen wechseln sich Patzer-Check und hängende Figuren ab', () => {
    const kinds = Array.from({ length: 8 }, (_, dayIndex) => buildPlan({ minutes: 10, dayIndex, round: 0, due: { puzzle: 0, opening: 0, mistake: 0, endgame: [] }, weaknesses: [], stage: 0, stageStat: { hits: 0, tries: 0 }, newLine: null, endgame: null, games: { analysed: 0, blunders: 0 } }).blocks.map((b) => b.kind)).flat()
    expect(kinds.filter((k) => k === 'check').length).toBe(2)
    expect(kinds.filter((k) => k === 'hanging').length).toBe(2)
  })
})
