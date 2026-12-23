import { beforeEach, describe, expect, it } from 'vitest'
import { db, type MistakeData } from '../src/lib/db'
import { importPgnText } from '../src/lib/import'
import { answerCard, dueCards, ensureCard, NEW_MISTAKES, waitingMistakes } from '../src/lib/srs'
import { deleteGames, forgetDeleted } from '../src/lib/sync'

const D = 86_400_000, T = new Date(2026, 5, 1, 12).getTime()
const mistake = (drop: number) => ({ mistake: { drop: [80, 80 - drop] } as MistakeData })
beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

describe('Eigene Fehler', () => {
  it('kommen in kleinen Mengen, die teuersten zuerst, und stapeln sich nicht', async () => {
    for (let i = 1; i <= 40; i++) await ensureCard(`mi:g:${i}`, 'mistake', mistake(i), undefined, T)
    const day1 = await dueCards(['mistake'], T)
    expect(day1.map((c) => c.id)).toEqual([40, 39, 38, 37, 36].map((i) => `mi:g:${i}`))
    // Zwei erledigt: heute bleiben drei, es rückt nichts nach
    for (const c of day1.slice(0, 2)) await answerCard(c.id, 'good', T)
    expect(await dueCards(['mistake'], T)).toHaveLength(3)
    for (const c of day1.slice(2)) await answerCard(c.id, 'again', T)
    expect(await dueCards(['mistake'], T)).toHaveLength(0)
    // Morgen: drei Wiederholungen und wieder fünf neue
    const day2 = await dueCards(['mistake'], T + D)
    expect(day2.filter((c) => c.lastDay)).toHaveLength(3)
    expect(day2.filter((c) => !c.lastDay)).toHaveLength(NEW_MISTAKES)
    // Aufgeräumt wird nur, was heute nicht dran ist
    const wait = await waitingMistakes(T + D)
    expect(wait).toHaveLength(30)
    await db.cards.bulkDelete(wait)
    expect(await db.cards.count()).toBe(10)
  })
  it('andere Wiederholungen sind nicht begrenzt', async () => {
    for (let i = 0; i < 20; i++) await ensureCard(`pz:${i}`, 'puzzle', {}, undefined, T)
    expect(await dueCards(undefined, T)).toHaveLength(20)
  })
})

describe('Gelöschte Partien', () => {
  it('kommen beim nächsten Laden nicht zurück, außer man will es', async () => {
    const pgn = '[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0'
    expect((await importPgnText(pgn, 'A', false)).added).toBe(1)
    const id = (await db.games.toCollection().primaryKeys())[0]!
    await deleteGames(db, [id])
    expect(await importPgnText(pgn, 'A', false)).toMatchObject({ added: 0, deleted: [id] })
    await forgetDeleted(db, [id])
    expect((await importPgnText(pgn, 'A', false)).added).toBe(1)
  })
})
