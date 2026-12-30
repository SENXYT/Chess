import { describe, expect, it } from 'vitest'
import { playMoves, START_FEN, uciOf } from '../src/lib/chess'
import { explainGood, explainMistake } from '../src/lib/explain'
import { spokenForm } from '../src/lib/stimme'

const cp = (n: number) => ({ cp: n, mate: null })
/** `before` = Züge bis zur Stellung, `line` = gespielter Zug und Fortsetzung, `best` = besserer Weg */
function weak(before: string, line: string, best: string, from = 0, to = -100) {
  const fen = before ? playMoves(START_FEN, before.split(' ')).at(-1)!.after : START_FEN
  const uci = (f: string, l: string) => playMoves(f, l.split(' ')).map(uciOf)
  const [played, ...reply] = uci(fen, line)
  return explainMistake({ fen, played: played!, bestPv: uci(fen, best), replyPv: reply, before: cp(from), after: cp(to) })
}

describe('Kleine Gründe bei ruhigen Zügen', () => {
  it('eine Figur wird vertrieben', () => {
    const x = weak('e4 c5 Nf3 e6 d4', 'Nc6 d5 Na5 d6', 'cxd4 Nxd4 Nf6 Nc3')
    expect(x.text).toEqual(['Der Gegner antwortet: Bauer nach d5. Das greift deinen Springer auf c6 an, und er muss gleich wieder ziehen.'])
    expect(x.clear).toBe(false) // macht aus „Ungenau“ nie einen Fehler
    expect(weak('e4 g6 Nf3 Bg7', 'Ng5 e5 d3 h6 Nf3 d6', 'd4 d6 Nc3 Nf6').text[0]).toBe('Kurz darauf spielt der Gegner Bauer nach h6. Das greift deinen Springer auf g5 an, und er muss dort wieder weg.')
  })
  it('zählt nicht, wenn es mit dem besseren Zug genauso käme', () => {
    expect(weak('e4 c5 Nf3 e6 d4', 'Nc6 d5 Na5 d6', 'Nc6 d5 Nce7 c4').text).toEqual([])
  })
  it('Springer am Rand', () => {
    expect(weak('e4 e5 Nf3 Nc6 Bc4', 'Nh6 O-O Be7 d3', 'Nf6 d3 Be7 O-O').text).toEqual(['Auf h6 erreicht der Springer höchstens 4 Felder. Weiter in der Mitte wären es mehr.'])
  })
  it('Entwicklung, aber nie als Grund für einen schweren Fehler', () => {
    const line = ['a5 d3 Be7 O-O', 'Nf6 d3 Be7 O-O'] as const
    expect(weak('e4 e5 Nf3 Nc6 Bc4', ...line).text).toEqual(['Der Bauer am Rand hat Zeit. Wichtiger war es, eine neue Figur ins Spiel zu bringen.'])
    expect(weak('e4 e5 Nf3 Nc6 Bc4', ...line, 0, -500).text).toEqual([])
  })
  it('Bauern hintereinander und Mattdrohung', () => {
    expect(weak('e4 e5 Nf3 Nc6 Bb5', 'd6 O-O a6 Bxc6 bxc6 d3', 'Nf6 O-O Be7 d3 O-O Re1').text[0]).toBe('Nach dem Tausch auf c6 stehen zwei deiner Bauern hintereinander. Sie können sich nicht gegenseitig decken.')
    expect(weak('e4 e5 Bc4 Nc6', 'a3 Qh4 Nf3 Qf6', 'Nf3 Bc5').text.join()).not.toContain('Matt')
    expect(weak('e4 e5 Bc4', 'Nc6 Qh5 g6', 'Nf6 d3 Nc6').text[0]).toBe('Der Gegner antwortet: Dame nach h5. Damit droht er Matt: Dame schlägt Bauer auf f7, Matt.')
  })
  it('jeder neue Satz hat eine gesprochene Form', () => {
    for (const t of ['Das greift deine Dame auf d7 an, und sie muss gleich wieder ziehen.', 'Kurz darauf muss dein König ziehen.', 'Damit droht er Matt: Dame nach g7, Matt.', 'Wichtiger war es, eine neue Figur ins Spiel zu bringen.'])
      expect(spokenForm(t), t).not.toBeNull()
  })
})

describe('Was ein ruhiger Zug bringt', () => {
  const good = (fen: string, uci: string) => explainGood(fen, [uci])
  it('greift an, deckt, tauscht, offene Linie', () => {
    expect(good('4k3/8/8/3n4/8/8/4K3/7R w - - 0 30', 'h1h5')).toEqual(['Der Zug droht, den gegnerischen Springer auf d5 zu schlagen.'])
    expect(good('4k3/2p5/3b4/8/8/5K2/3B4/8 w - - 0 30', 'd2f4')).toEqual(['Der Zug bietet einen Tausch an: dein Läufer gegen den gegnerischen Läufer.'])
    expect(good('3rk3/8/8/8/8/P7/PP2K3/R7 w - - 0 30', 'a1g1')).toEqual(['Auf dieser Linie steht kein Bauer mehr. Der Turm kann von hier weit ins Brett hinein.'])
    expect(good('4k3/8/8/8/8/4K3/PPP5/N7 w - - 0 30', 'c2c3')).toEqual([])
  })
})
