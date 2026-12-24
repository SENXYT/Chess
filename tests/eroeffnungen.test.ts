import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { repertoireLines } from '../src/lib/analysis'
import { db } from '../src/lib/db'
import { dueOpeningItems, finishLine, loadRepertoire, markLineKnown, nextNewLine, resetOpenings, setOpeningMode } from '../src/lib/openings-store'
import { loadSession, refreshOpeningBlock, startSession } from '../src/lib/session'

const DAY = 86_400_000
const T = new Date('2026-05-04T12:00').getTime()
const lineOf = async (id: string, n = 0) => (await loadRepertoire()).byId.get(id)![n]!.line

describe('Auswahl der Eröffnungen', () => {
  beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

  it('bringt nur Neues aus Eröffnungen, die man lernen will', async () => {
    expect(nextNewLine(await loadRepertoire())!.line.openingId).toBe('schottisch')
    await setOpeningMode('schottisch', 'kann', T)
    for (const id of ['london', 'caro-kann', 'damengambit_abgelehnt']) await setOpeningMode(id, 'aus', T)
    expect(nextNewLine(await loadRepertoire())).toBeUndefined()
    await setOpeningMode('koenigsindisch', 'lernen', T)
    const n = nextNewLine(await loadRepertoire())!
    expect(n.line.openingId).toBe('koenigsindisch')
    await markLineKnown(n.line.id, true, T)
    const m = nextNewLine(await loadRepertoire())!
    expect(m.line.openingId).toBe('koenigsindisch')
    expect(m.line.id).not.toBe(n.line.id)
    expect(await db.cards.count()).toBe(0) // nur gesagt, nicht geübt
  })
  it('fragt weggelegte Eröffnungen nicht mehr ab', async () => {
    await finishLine(await lineOf('caro-kann'), new Set(), T)
    const later = T + 40 * DAY
    expect((await dueOpeningItems(undefined, later)).length).toBeGreaterThan(3)
    await setOpeningMode('caro-kann', 'aus', T)
    expect(await dueOpeningItems(undefined, later)).toHaveLength(0)
  })
  it('fängt eine Eröffnung neu an, ohne eine andere anzufassen', async () => {
    await finishLine(await lineOf('schottisch'), new Set(), T)
    await setOpeningMode('italienisch', 'lernen', T)
    await finishLine(await lineOf('italienisch'), new Set(), T)
    const before = (await dueOpeningItems('schottisch', T + 40 * DAY)).length
    await resetOpenings(['italienisch'])
    const rep = await loadRepertoire()
    expect(rep.byId.get('italienisch')!.map((l) => l.state).slice(0, 2)).toEqual(['neu', 'gesperrt'])
    expect(rep.byId.get('schottisch')![0]!.state).toBe('gelernt')
    expect(await dueOpeningItems('schottisch', T + 40 * DAY)).toHaveLength(before)
    await resetOpenings(rep.openings.map((o) => o.def.id))
    expect(await db.cards.count()).toBe(0)
    expect(await db.lineStates.count()).toBe(0)
  })
  it('tauscht die neuen Züge auch im schon begonnenen Training aus', async () => {
    const s = await startSession(T)
    const old = s.plan.blocks.find((b) => b.kind === 'opening-new')!
    await setOpeningMode(old.openingId!, 'kann', T)
    await refreshOpeningBlock(T)
    const now = (await loadSession(T))!.plan.blocks.find((b) => b.id === old.id)!
    expect(now.openingId).not.toBe(old.openingId)
    for (const o of (await loadRepertoire()).openings) await setOpeningMode(o.def.id, 'aus', T)
    await refreshOpeningBlock(T)
    expect((await loadSession(T))!.plan.blocks.some((b) => b.kind === 'opening-new')).toBe(false)
  })
  it('nennt in alten Partien nur das „gelernt“, was damals schon gelernt war', async () => {
    const line = await lineOf('london')
    await finishLine(line, new Set(), T)
    await setOpeningMode('italienisch', 'kann', T + DAY)
    const { lines, learned } = await repertoireLines()
    expect(lines.length).toBeGreaterThan(30)
    expect(learned(T - 1)).toHaveLength(0)
    expect(learned(T).map((l) => l.id)).toEqual([line.id])
    expect(new Set(learned(T + DAY).map((l) => l.openingId))).toEqual(new Set(['london', 'italienisch']))
  })
})
