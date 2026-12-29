import { beforeEach, describe, expect, it } from 'vitest'
import { buildReport, gameMoves, mistakesOf, repertoireCheck } from '../src/lib/analysis'
import { exportAll, importAll, backupDue } from '../src/lib/backup'
import { db, type GameRow, type PlyEval } from '../src/lib/db'
import { explainMistake } from '../src/lib/explain'
import { parseGame } from '../src/lib/import'
import { openingLines } from '../src/lib/repertoire'
import { openingById } from '../src/data/openings'
import { bumpProgress, finishBlock, isComplete, loadSession, startSession } from '../src/lib/session'
import { ensureCard } from '../src/lib/srs'
import { byOpening, consistency, ratingByDay } from '../src/lib/stats'
import { findWeaknesses } from '../src/lib/weakness'
import { recordEndgame, solvedPositions, stage2Open } from '../src/lib/endgames-store'
import { ENDGAMES } from '../src/data/endgames'

const PGN = `[Event "Test"]
[Site "https://lichess.org/abcd1234"]
[UTCDate "2026.03.04"]
[UTCTime "18:00:00"]
[White "Anna"]
[Black "Bert"]
[Result "1-0"]
[WhiteElo "512"]
[BlackElo "530"]
[TimeControl "600+0"]

1. e4 { [%clk 0:10:00] } e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`
const ev = (cp: number | null, best: string, pv: string[] = [best], mate: number | null = null): PlyEval => ({ cp, mate, best, pv, alts: [] })
const evals: PlyEval[] = [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(10, 'g8f6'), ev(10, 'g1f3'), ev(0, 'g7g6', ['g7g6', 'h5f3']), ev(null, 'h5f7', ['h5f7'], 1), { cp: 10_000, mate: null, best: null, pv: [], alts: [] }]

describe('PGN lesen', () => {
  it('erkennt Seite, Datum, Wertung und Link', () => {
    const g = parseGame(PGN, 'bert', 'lichess', 0)!
    expect(g).toMatchObject({ id: 'lichess:abcd1234', myColor: 'b', result: '1-0', whiteElo: 512, url: 'https://lichess.org/abcd1234', timeClass: 'Schnell' })
    expect(g.moves).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
    expect(new Date(g.at).toISOString()).toBe('2026-03-04T18:00:00.000Z')
  })
  it('lehnt fremde Partien, Varianten und Unsinn ab', () => {
    expect(parseGame(PGN, 'carla', 'lichess', 0)).toBeNull()
    expect(parseGame(PGN.replace('[Event', '[Variant "Atomic"]\n[Event'), 'bert', 'lichess', 0)).toBeNull()
    expect(parseGame('kein pgn', 'x', 'pgn', 0)).toBeNull()
  })
})

describe('Auswertung', () => {
  const g = { ...parseGame(PGN, 'bert', 'lichess', 0)!, evals }
  const moves = gameMoves(g)
  const report = buildReport(g, moves, evals, [])
  it('findet den Patzer und macht daraus eine Übung', () => {
    expect(report.blunders).toBe(1)
    expect(report.moments).toHaveLength(1)
    expect(report.moments[0]!.ply).toBe(5)
    expect(report.moments[0]!.motifs).toContain('mateIn1')
    const [x] = mistakesOf({ ...g, report }, moves)
    expect(x!.data).toMatchObject({ played: 'Nf6', best: 'g7g6' })
    expect(x!.data.fen).toBe(moves[5]!.before)
  })
  it('Matt am Ende ist kein Fehler des Gewinners', () => {
    expect(report.classes[6]).toBe('best')
  })
  it('erklärt nur Nachprüfbares: ohne klaren Grund kein Text', () => {
    const x = explainMistake({ fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', played: 'a2a3', bestPv: ['e2e4'], replyPv: ['e7e5'], before: { cp: 30, mate: null }, after: { cp: 0, mate: null } })
    expect(x.text).toEqual([])
  })
  it('zeigt, wo das Repertoire verlassen wurde', () => {
    const lines = openingLines(openingById('caro-kann')!)
    const m = gameMoves({ moves: ['e4', 'c6', 'd4', 'Nf6'] })
    const r = repertoireCheck({ myColor: 'b' }, m, lines)
    expect(r.leftBookAt).toBe(3)
    expect(r.bookExpected).toEqual(['d5'])
    // Weicht der Gegner ab, ist das kein Verlassen meinerseits
    expect(repertoireCheck({ myColor: 'b' }, gameMoves({ moves: ['e4', 'c6', 'a4', 'd5'] }), lines).leftBookAt).toBeNull()
  })
})

const game = (i: number, blunders: number, accuracy: number, extra: Partial<GameRow> = {}): GameRow => ({
  id: `g${i}`, source: 'pgn', at: i * 86_400_000, addedAt: 0, white: 'a', black: 'b', myColor: 'w', result: '1-0', moves: [], state: 'done', evals: [],
  report: { classes: [], losses: [], accuracy, phaseAccuracy: { opening: null, middlegame: null, endgame: null }, blunders, mistakes: 0, inaccuracies: 0, moments: blunders ? [{ ply: 1, cls: 'blunder', motifs: ['fork'], text: [] }] : [], leftBookAt: null, bookExpected: [], openingId: null },
  ...extra,
})

describe('Statistik', () => {
  it('Beständigkeit braucht mindestens fünf Partien und vergleicht mit den zehn davor', () => {
    expect(consistency([1, 2, 3, 4].map((i) => game(i, 1, 80)))).toBeNull()
    const c = consistency([...Array(20).keys()].map((i) => game(i, i < 10 ? 4 : 1, i < 10 ? (i % 2 ? 50 : 90) : 80)))!
    expect(c.now).toMatchObject({ games: 10, blunders: 1, spread: 0 })
    expect(c.before).toMatchObject({ blunders: 4, spread: 20 })
  })
  it('Schwäche nennt die echte Zahl der Partien', () => {
    const w = findWeaknesses([], [...Array(10).keys()].map((i) => game(i, i < 4 ? 1 : 0, 80)), 500)
    expect(w[0]).toMatchObject({ key: 'fork', why: 'Du hast in 4 der letzten 10 Partien eine Gabel übersehen.' })
    expect(findWeaknesses([], [game(1, 1, 80)], 500)).toEqual([])
  })
  it('Ergebnisse je Eröffnung und letzter Wert je Tag', () => {
    const o = byOpening([game(1, 0, 1, { openingName: 'Schottisch: Hauptvariante' }), game(2, 0, 1, { openingName: 'Schottisch', result: '0-1' }), game(3, 0, 1, { result: '*', openingName: 'Schottisch' })], () => undefined)
    expect(o).toEqual([{ name: 'Schottisch (Weiß)', win: 1, draw: 0, loss: 1, total: 2 }])
    const t = new Date(2026, 0, 5, 12).getTime()
    expect(ratingByDay([{ at: t, rating: 500, rd: 1 }, { at: t + 1000, rating: 510, rd: 1 }])).toEqual([{ day: '2026-01-05', rating: 510 }])
  })
})

describe('Datenbank', () => {
  beforeEach(async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
  it('Sicherung stellt alles wieder her, auch Datumswerte', async () => {
    await ensureCard('eg:x', 'endgame', { endgameId: 'x' }, 'good', Date.UTC(2026, 0, 5, 12))
    const before = await db.cards.get('eg:x')
    const text = JSON.stringify(await exportAll())
    await db.cards.clear()
    await importAll(text)
    expect(await db.cards.get('eg:x')).toEqual(before)
  })
  it('kaputte Sicherung lässt die Daten unberührt', async () => {
    await db.kv.put({ key: 'a', value: 1 })
    await expect(importAll('{"format":"x"}')).rejects.toThrow('keine Sicherung')
    expect(await db.kv.get('a')).toBeTruthy()
  })
  it('erinnert nach 14 Tagen an die Sicherung', () => {
    const D = 86_400_000
    expect(backupDue({ installedAt: D, lastBackup: 0, backupSnooze: 0 }, 10 * D)).toBe(false)
    expect(backupDue({ installedAt: D, lastBackup: 0, backupSnooze: 0 }, 16 * D)).toBe(true)
    expect(backupDue({ installedAt: D, lastBackup: 0, backupSnooze: 15 * D }, 16 * D)).toBe(false)
  })
  it('Einheit: Stand bleibt erhalten, danach neue Runde, morgen neuer Plan', async () => {
    const t = new Date(2026, 0, 5, 12).getTime()
    const s = await startSession(t)
    expect(s.plan.blocks.length).toBeGreaterThan(1)
    await bumpProgress(s.day, s.plan.blocks[0]!.id)
    await finishBlock(s.day, s.plan.blocks[0]!.id, t)
    const again = await startSession(t)
    expect(again.done).toEqual([s.plan.blocks[0]!.id])
    expect(again.plan.progress[s.plan.blocks[0]!.id]).toBe(1)
    for (const b of s.plan.blocks) await finishBlock(s.day, b.id, t)
    expect(isComplete((await loadSession(t))!)).toBe(true)
    expect((await db.days.get('2026-01-05'))!.planDone).toBe(true)
    expect((await startSession(t)).plan.round).toBe(1)
    expect(await loadSession(t + 86_400_000)).toBeNull()
  })
  it('Endspiel: Es zählt der zeitlich letzte Versuch, nicht der zuletzt gespeicherte', () => {
    expect([...solvedPositions([{ id: 1, at: 20, endgameId: 'x:0', success: true }, { id: 2, at: 10, endgameId: 'x:0', success: false }])]).toEqual(['x:0'])
  })
  it('Stufe 2 der Endspiele öffnet sich erst nach allen Grundlagen', async () => {
    const ids = ENDGAMES.filter((e) => e.stage === 1).flatMap((e) => e.positions.map((_, i) => `${e.id}:${i}`))
    for (const id of ids.slice(1)) await recordEndgame(id, true)
    expect(stage2Open(solvedPositions(await db.endgameResults.toArray()))).toBe(false)
    await recordEndgame(ids[0]!, false)
    await recordEndgame(ids[0]!, true)
    expect(stage2Open(solvedPositions(await db.endgameResults.toArray()))).toBe(true)
  })
})
