import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { OPENINGS } from '../src/data/openings'
import { canPunish, otherReplies, punishItems, replyKind, replyText, type Replies } from '../src/lib/antworten'
import { playMoves, tryMove } from '../src/lib/chess'
import { openingLines } from '../src/lib/repertoire'

const all = JSON.parse(readFileSync('public/data/antworten.json', 'utf8')) as Replies
const openings = OPENINGS.map((o) => ({ o, lines: openingLines(o) }))

describe('Andere Züge des Gegners', () => {
  it('Jede Antwort ist spielbar, begründet und steht in Worten da', () => {
    let n = 0
    const seen = new Set<string>()
    for (const { o, lines } of openings)
      for (const s of lines.flatMap((l) => l.steps).filter((x) => !x.mine)) {
        const list = all[s.key] ?? []
        expect(list.reduce((a, r) => a + r.share, 0)).toBeLessThanOrEqual(103)
        for (const r of otherReplies(all, s.key, s.san)) {
          if (seen.has(s.key + r.san)) continue
          seen.add(s.key + r.san)
          const m = tryMove(s.fenBefore, r.san)
          expect(m, `${s.key} ${r.san}`).not.toBeNull()
          // Ohne Antwort nur, wenn die App dafür eine eigene Variante hat
          if (!r.pv) {
            expect(openings.some((x) => x.o.color === o.color && x.lines.some((l) => l.steps.some((y) => !y.mine && y.key === s.key && y.san === r.san)))).toBe(true)
            continue
          }
          n++
          expect(playMoves(m!.after, r.pv).length).toBe(r.pv.length)
          const text = replyText(s.fenBefore, r, o.color).join(' ')
          expect(text.length).toBeGreaterThan(15)
          expect(text).not.toMatch(/undefined|null|\b[KQRBN]x?[a-h][1-8]/)
        }
      }
    expect(n).toBeGreaterThan(150)
  }, 30_000)

  it('Fehler zum Üben: jede Stellung einmal, die häufigsten zuerst, der Gegner zieht den Fehler selbst', () => {
    for (const { o, lines } of openings) {
      const items = punishItems(lines, all, o.name)
      expect(new Set(items.map((x) => x.key)).size).toBe(items.length)
      expect(canPunish(lines, all)).toBe(items.length > 0)
      for (const it of items) {
        expect(playMoves('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', it.before).at(-1)!.after).toBe(it.fen)
        expect(tryMove(it.fen, it.san)!.color).toBe(o.color)
      }
    }
    expect(openings.flatMap(({ o, lines }) => punishItems(lines, all, o.name)).length).toBeGreaterThan(30)
  }, 30_000)

  it('Ein Fehler braucht einen handfesten Grund', () => {
    // 1. e4 e5 2. Sf3 a6: Der Bauer auf e5 geht verloren.
    const fen = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2'
    expect(replyKind(fen, { san: 'Nc6', share: 50, before: { cp: -30, mate: null }, after: { cp: -35, mate: null }, pv: ['d2d4'] }, 'w')).toBe('gut')
    expect(replyKind(fen, { san: 'a6', share: 5, before: { cp: -30, mate: null }, after: { cp: -150, mate: null }, pv: ['f3e5', 'd7d6', 'e5f3', 'g8f6'] }, 'w')).toBe('fehler')
    expect(replyKind(fen, { san: 'a6', share: 5, before: { cp: -30, mate: null }, after: { cp: -130, mate: null }, pv: ['b1c3', 'b8c6'] }, 'w')).toBe('schwach')
  })
})
