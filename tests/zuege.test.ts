import { describe, expect, it } from 'vitest'
import daten from './chesscom-genauigkeit.json'
import { buildReport, gameMoves, REPORT_VERSION, upgradeReports } from '../src/lib/analysis'
import { castleTarget, START_FEN, tryMove } from '../src/lib/chess'
import { db, type GameRow, type PlyEval } from '../src/lib/db'
import { accuracyOf, lichessAccuracy, mean, moveWeight } from '../src/lib/eval'
import { explainGood, explainMistake } from '../src/lib/explain'
import { threatMoves } from '../src/lib/facts'
import { specialClass } from '../src/lib/special'
import { moveWords, plain } from '../src/lib/words'
import { ensureCard } from '../src/lib/srs'

const w = (fen: string, m: string) => moveWords(tryMove(fen, m)!)
const ev = (cp: number | null, best: string, alts: [string, number][] = [], mate: number | null = null): PlyEval => ({ cp, mate, best, pv: [best], alts: alts.map(([move, c]) => ({ move, cp: c, mate: null })) })

describe('Züge in Worten', () => {
  it('nennt Figur, Ziel und Folge', () => {
    expect(w(START_FEN, 'Nf3')).toBe('Springer nach f3')
    expect(w('4k3/8/3p4/8/8/8/3Q4/4K3 w - - 0 1', 'Qxd6')).toBe('Dame schlägt Bauer auf d6')
    expect(w('6k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', 'Re8#')).toBe('Turm nach e8, Matt')
    expect(w('8/P6k/8/8/8/8/8/K7 w - - 0 1', 'a8=Q')).toBe('Bauer nach a8 und wird zur Dame')
    expect(w('4k3/8/8/8/8/8/8/4K2R w K - 0 1', 'O-O')).toBe('Kurze Rochade (König nach g1)')
  })
  it('übersetzt Kurzschrift in Texten', () => {
    expect(plain('Später c6-c5. Schwarz greift d4 mit c7-c5 an.')).toBe('Später Bauer nach c5. Schwarz greift d4 mit dem Bauernzug nach c5 an.')
    expect(plain('Droht Sxc7+ und Lf4, dann O-O. Der Bauer d5 bleibt.')).toBe('Droht Springer schlägt c7 mit Schach und Läufer f4, dann kurze Rochade. Der Bauer d5 bleibt.')
  })
})

describe('Warum ein Zug gut oder schlecht ist', () => {
  it('erklärt eine gewonnene Figur und den eingestellten Springer', () => {
    // Weiß nimmt den ungedeckten Springer
    expect(explainGood('3rk3/8/8/4n3/5B2/8/8/3RK3 w - - 0 1', ['f4e5', 'd8d1', 'e1d1'])[0]).toBe('Der Zug gewinnt den gegnerischen Springer auf e5. Er ist nicht gedeckt.')
    const x = explainMistake({ fen: '4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1', played: 'f3e5', bestPv: ['f3d4'], replyPv: ['d6e5'], before: { cp: 200, mate: null }, after: { cp: -200, mate: null } })
    expect(x.motifs).toContain('hangingPiece')
    expect(x.text).toEqual(['Der Gegner kann deinen Springer auf e5 mit dem Bauern schlagen. Er ist nicht gedeckt.', 'Vorher auf f3 stand er sicher.'])
  })
  it('spricht den Leser richtig an, wenn der Gegner zieht', () => {
    const x = explainMistake({ fen: '4k3/8/3p4/8/8/5N2/8/4K3 w - - 0 1', played: 'f3e5', bestPv: [], replyPv: ['d6e5'], before: { cp: 200, mate: null }, after: { cp: -200, mate: null }, me: 'b' })
    expect(x.text[0]).toContain('Du kannst den gegnerischen Springer auf e5 mit dem Bauern schlagen')
  })
  it('erkennt Rettung, verhindertes Matt und neue Drohung', () => {
    // Der Springer auf e5 ist vom Bauern angegriffen und zieht weg
    expect(explainGood('4k3/8/3p4/4N3/8/8/8/4K3 w - - 0 1', ['e5f3']).join(' ')).toContain('Der Zug bringt deinen Springer aus der Gefahr.')
    // Schwarz droht Matt auf der Grundreihe, h2-h3 macht Luft
    expect(explainGood('4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', ['h2h3']).join(' ')).toContain('Der Zug verhindert Matt. Der Gegner drohte: Turm nach e1, Matt.')
    expect(explainGood('3r2k1/5ppp/8/8/8/8/8/K3R3 w - - 0 1', ['e1d1']).join(' ')).toContain('droht')
  })
  it('sagt nichts, wenn nichts nachweisbar ist', () => {
    expect(explainGood('4k3/p7/8/8/8/8/P7/4K3 w - - 0 30', ['e1d2'])).toEqual([])
  })
  it('zeigt, was der Gegner droht', () => {
    expect(threatMoves('4r1k1/8/8/8/8/8/5PPP/6K1 w - - 0 1', 'w').map((t) => t.move.san)).toEqual(['Re1#'])
    expect(threatMoves(START_FEN, 'w')).toEqual([])
  })
})

describe('Genauigkeit', () => {
  it('liegt nah an echten Werten von Chess.com', () => {
    // `halb`: Züge in schon entschiedenen Stellungen
    const d = daten.map((x) => Math.abs(accuracyOf(x.verlust, x.verlust.map((_, i) => ((x.halb as number[]).includes(i) ? 0.5 : 1))) - x.chesscom))
    expect(d.length).toBe(206)
    expect(mean(d)).toBeLessThan(3.6)
    expect(moveWeight({ cp: -1200, mate: null })).toBe(0.5)
    expect(moveWeight({ cp: 400, mate: null })).toBe(1)
  })
  it('fehlerfrei ist 100, Patzer ziehen stark herunter', () => {
    expect(accuracyOf([0, 0, 0])).toBe(100)
    expect(accuracyOf([0, 0, 30, 0, 30])).toBeLessThan(50)
    expect(lichessAccuracy([50, 50, 50, 50, 50], 'w')).toEqual({ w: 100, b: 100 })
  })
})

describe('Besondere Züge', () => {
  const s = (fen: string, uci: string, before: PlyEval, after: PlyEval, loss = 0, prevLoss = 0) => specialClass({ move: tryMove(fen, uci)!, prev: null, before, after, loss, prevLoss })
  // Läuferopfer auf h7: Der König darf ihn nehmen
  const opfer = '5rk1/5ppp/8/8/8/3B4/8/K2Q4 w - - 0 1'
  it('Brillant braucht ein echtes Opfer und keinen fast gleich guten einfachen Zug', () => {
    expect(s(opfer, 'd3h7', ev(700, 'd3h7', [['d1h5', 100]]), ev(700, 'g8h7'))).toBe('brilliant')
    expect(s(opfer, 'd3h7', ev(1000, 'd3h7', [['d1h5', 950]]), ev(1000, 'g8h7'))).toBeNull()
    expect(s('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7', ev(500, 'a1a7', [['a1a6', 200]]), ev(500, 'e8d8'))).not.toBe('brilliant')
  })
  it('Stark ist nur der einzige gute Zug, nicht einfaches Schlagen', () => {
    expect(s('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a7', ev(200, 'a1a7', [['a1a6', 0]]), ev(200, 'e8d8'))).toBe('great')
    expect(s('4k3/8/8/n7/8/8/8/R3K3 w - - 0 1', 'a1a5', ev(500, 'a1a5', [['a1a4', 0]]), ev(500, 'e8d8'))).toBeNull()
  })
  it('Chance verpasst: Fehler des Gegners nicht genutzt, aber nicht verloren', () => {
    expect(s('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a2', ev(400, 'a1a7'), ev(0, 'e8d8'), 31, 25)).toBe('miss')
    expect(s('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1a2', ev(400, 'a1a7'), ev(0, 'e8d8'), 31, 0)).toBeNull()
  })
})

describe('Alte Auswertungen', () => {
  const evals = [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(30, 'g1f3'), ev(500, 'd2d4')]
  const g: GameRow = { id: 'x', source: 'pgn', at: 1, addedAt: 1, white: 'A', black: 'B', myColor: 'b', result: '1-0', moves: ['e4', 'e5', 'Nf3'], state: 'done', evals }
  it('werden ohne neues Rechnen erneuert, Übungen behalten ihren Lernstand', async () => {
    const moves = gameMoves({ moves: ['e4', 'f6', 'd4'] })
    const alt = { ...g, moves: ['e4', 'f6', 'd4'], evals: [ev(30, 'e2e4'), ev(30, 'e7e5'), ev(400, 'd2d4'), ev(400, 'e7e5')] }
    const report = { ...buildReport(alt, moves, alt.evals, []), v: undefined, accuracy: 90 }
    await db.games.put({ ...alt, report })
    await ensureCard('mi:x:1', 'mistake', { mistake: { gameId: 'x', ply: 1, fen: moves[1]!.before, played: 'f6', best: 'e7e5', bestLine: ['e7e5'], accepted: ['e7e5'], explanation: ['alt Lxd6'], motifs: [], label: '' } })
    const before = (await db.cards.get('mi:x:1'))!
    expect(await upgradeReports()).toBe(1)
    const neu = (await db.games.get('x'))!.report!
    expect(neu.v).toBe(REPORT_VERSION)
    expect(neu.accuracy).toBeLessThan(90)
    const card = (await db.cards.get('mi:x:1'))!
    expect(card.mistake!.explanation).not.toContain('alt Lxd6')
    expect(card.mistake!.replyLine).toEqual(['d2d4'])
    expect(card.fsrs).toEqual(before.fsrs)
    expect(await upgradeReports()).toBe(0)
  })
  it('viele Partien werden in Päckchen gespeichert, keine bleibt liegen', async () => {
    await db.games.clear()
    const report = { ...buildReport(g, gameMoves(g), evals, []), v: 1 }
    await db.games.bulkPut(Array.from({ length: 27 }, (_, i) => ({ ...g, id: `p${i}`, at: i, report })))
    expect(await upgradeReports()).toBe(27)
    expect((await db.games.toArray()).every((x) => x.report!.v === REPORT_VERSION)).toBe(true)
  })
})

describe('Rochade durch weites Ziehen', () => {
  const fen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQ - 0 1'
  it('erkennt die Seite am Weg des Königs', () => {
    expect(castleTarget(fen, 'e1', 3, 0)).toBe('g1')
    expect(castleTarget(fen, 'e1', 5, 0.6)).toBe('g1')
    expect(castleTarget(fen, 'e1', -4, 0)).toBe('c1')
  })
  it('macht nichts bei kurzem oder schrägem Weg, fehlendem Recht oder anderen Figuren', () => {
    expect(castleTarget(fen, 'e1', 1, 0)).toBeNull()
    expect(castleTarget(fen, 'e1', 3, 2)).toBeNull()
    expect(castleTarget(fen.replace('KQ', 'Q'), 'e1', 3, 0)).toBeNull()
    expect(castleTarget(fen, 'a1', 3, 0)).toBeNull()
  })
})
