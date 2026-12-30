import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { OPENINGS } from '../src/data/openings'
import { punishItems } from '../src/lib/antworten'
import { openingLines } from '../src/lib/repertoire'
import { isOldReport, REPORT_VERSION } from '../src/lib/analysis'
import { playMoves, tryMove } from '../src/lib/chess'
import { standing, withoutSolution } from '../src/lib/comment'
import { explainGood, explainMistake } from '../src/lib/explain'

const cp = (n: number) => ({ cp: n, mate: null }), mate = (n: number) => ({ cp: null, mate: n })

describe('Begründungen versprechen nicht zu viel', () => {
  it('Zurückschlagen ist kein Gewinn, ein geschenkter Turm schon', () => {
    const [take] = playMoves('6k1/3p1ppp/4r3/8/8/8/3PRPPP/6K1 w - - 0 1', ['Rxe6'])
    const back = tryMove(take!.after, 'd7e6')!
    expect(explainGood(back.before, ['d7e6'])[0]).toMatch(/^Der Zug gewinnt/)
    expect(explainGood(back.before, ['d7e6'], null, undefined, false, { prev: take })[0]).toBe('Du schlägst einfach zurück.')
  })
  it('Mitten im Damentausch wird nicht aufgehört zu zählen', () => {
    // Nach Dxd8 nimmt der Turm zurück: Das ist ein Tausch, kein Verlust der Dame
    const x = explainMistake({ fen: '3qr1k1/5ppp/8/8/8/8/3Q1PPP/3R2K1 w - - 0 1', played: 'h2h3', bestPv: [], replyPv: ['d8d2'], before: cp(0), after: cp(-150) })
    expect(x.text.join(' ')).not.toMatch(/verlierst du .*Dame/)
  })
  it('Wer sich in einem Zug mattsetzen lässt, erfährt es auch in verlorener Stellung', () => {
    const x = explainMistake({ fen: '3k4/Q3rppp/p1N5/8/pP3NP1/8/P1P2PP1/R5K1 b - - 3 26', played: 'd8e8', bestPv: [], replyPv: ['a7b8'], before: mate(-5), after: mate(-1) })
    expect(x.text[0]).toMatch(/^Danach kann der Gegner in einem Zug mattsetzen/)
  })
  it('Sind die Prozente gleich, zählt die Bewertung selbst', () => {
    expect(standing(mate(-3), mate(-9))).not.toMatch(/schlechter als vorher/)
    expect(standing(mate(9), mate(3))).not.toMatch(/schlechter als vorher/)
  })
  it('Eine verpasste Chance steht nicht zweimal da', () => {
    const t = ['Der Zug lässt eine Chance liegen. Möglich war: Springer nach e5.']
    expect(withoutSolution(t)).toEqual(['Der Zug lässt eine Chance liegen.'])
    expect(withoutSolution(t, true)).toEqual([])
  })
  it('Neuere Auswertungen vom anderen Gerät bleiben, nur ältere werden neu gebaut', () => {
    expect([undefined, REPORT_VERSION - 1, REPORT_VERSION, REPORT_VERSION + 1].map((v) => isOldReport({ v } as never))).toEqual([true, true, false, false])
  })
  it('Holt sich jemand den Bauern in derselben Folge zurück, ist er nicht „verloren“', () => {
    // 1. e4 e5 2. Sf3 Sc6 3. d4 De7: Weiß schlägt auf e5, danach nimmt Schwarz den Bauern wieder
    const all = JSON.parse(readFileSync('public/data/antworten.json', 'utf8'))
    const o = OPENINGS.find((x) => x.id === 'schottisch')!
    const items = punishItems(openingLines(o), all, o.name)
    expect(items.length).toBeGreaterThan(5)
    expect(items.some((x) => x.before.join(' ') === 'e4 e5 Nf3 Nc6 d4 Qe7')).toBe(false)
  })
})
