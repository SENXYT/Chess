import { threats, whySafe } from '../src/components/HangingDrill'
import { pickSide, wrongSide } from '../src/components/Task'
import { beforeEach, describe, expect, it } from 'vitest'
import { db, type MistakeData } from '../src/lib/db'
import { importPgnText } from '../src/lib/import'
import { answerCard, dueCards, ensureCard, mistakeGroups } from '../src/lib/srs'
import { deleteGames, forgetDeleted } from '../src/lib/sync'

const D = 86_400_000, T = new Date(2026, 5, 1, 12).getTime()
const mistake = (drop: number) => ({ mistake: { drop: [80, 80 - drop] } as MistakeData })
beforeEach(async () => { await Promise.all(db.tables.map((t) => t.clear())) })

describe('Eigene Fehler', () => {
  it('stehen alle bereit: Wiederholungen zuerst, dann die teuersten', async () => {
    for (let i = 1; i <= 40; i++) await ensureCard(`mi:g:${i}`, 'mistake', mistake(i), undefined, T)
    const day1 = await dueCards(['mistake'], T)
    expect(day1).toHaveLength(40)
    expect(day1.slice(0, 3).map((c) => c.id)).toEqual(['mi:g:40', 'mi:g:39', 'mi:g:38'])
    await answerCard('mi:g:7', 'again', T)
    expect(await dueCards(['mistake'], T)).toHaveLength(39)
    expect((await dueCards(['mistake'], T + D))[0]!.id).toBe('mi:g:7')
  })
  it('lassen sich in Gruppen aufräumen', async () => {
    for (const x of [5, 19, 20, 45]) await ensureCard(`mi:g:${x}`, 'mistake', mistake(x), undefined, x === 45 ? T - 31 * D : T)
    const g = mistakeGroups(await db.cards.toArray(), T)
    expect(g.klein.sort()).toEqual(['mi:g:19', 'mi:g:5'])
    expect(g.alt).toEqual(['mi:g:45'])
    expect(g.alle).toHaveLength(4)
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

describe('Aufgaben zum Antippen', () => {
  it('sagt bei jeder Figur dazu, wem sie gehört', () => {
    // Stellung aus einer echten Aufgabe: Schwarz ist am Zug, der Turm auf h4 hängt, die weiße Dame auf e6 ist gedeckt
    const fen = '5r2/1b1B1q1k/p3Q1pP/1p1p4/3Pp2r/2N5/PP4P1/R5KR b - - 1 2'
    expect(threats(fen, 'b').map((t) => t.text)).toEqual(['Dein Turm auf h4: angegriffen und von niemandem gedeckt.'])
    expect(whySafe(fen, 'e6', 'b')).toMatch(/^Die gegnerische Dame auf e6: ist gedeckt/)
  })
  it('nennt in Auftrag und Hinweis immer Besitzer und Farbe', () => {
    expect(pickSide('b', true).text).toBe('Tippe auf deine Figuren: Schwarz')
    expect(pickSide('w', false).text).toBe('Tippe auf die Figuren vom Gegner: Weiß')
    expect(wrongSide(pickSide('b', true))).toContain('deine Figuren (Schwarz)')
  })
})
