import { describe, expect, it } from 'vitest'
import { parseInfo, UciEngine, type EngineIO } from '../src/lib/engine'

/** Schein-Engine: antwortet nur auf „finish“ von außen oder auf „stop“. */
function fake() {
  let out: (l: string) => void = () => {}
  const log: string[] = []
  let busy = false
  const io: EngineIO = {
    onLine: (cb) => (out = cb),
    terminate: () => {},
    post: (l) => {
      log.push(l)
      queueMicrotask(() => {
        if (l === 'uci') out('uciok')
        if (l === 'isready') out('readyok')
        if (l.startsWith('go')) busy = true
        if (l === 'stop' && busy) finish('a2a3')
      })
    },
  }
  const finish = (mv: string) => {
    busy = false
    out('info depth 5 multipv 1 score cp 12 nodes 9 pv ' + mv)
    out('bestmove ' + mv)
  }
  return { io, log, finish }
}
const tick = () => new Promise((r) => setTimeout(r, 5))

describe('Engine-Warteschlange', () => {
  it('liest Infozeilen', () => {
    expect(parseInfo('info depth 9 seldepth 3 multipv 2 score mate -3 nodes 1 pv e2e4 e7e5')).toEqual({ depth: 9, index: 1, cp: null, mate: -3, pv: ['e2e4', 'e7e5'] })
    expect(parseInfo('info depth 9 score cp 3 upperbound pv e2e4')).toBeNull()
  })
  it('unterbricht die Hintergrundanalyse für das Spiel und setzt sie danach fort', async () => {
    const f = fake()
    const e = new UciEngine(() => f.io)
    const order: string[] = []
    const bg = e.analyse({ fen: 'BG', background: true }).then((r) => order.push('bg:' + r.best))
    await tick()
    const fg = e.analyse({ fen: 'FG' }).then((r) => order.push('fg:' + r.best))
    await tick()
    f.finish('e2e4')
    await fg
    await tick()
    f.finish('d2d4')
    await bg
    expect(order).toEqual(['fg:e2e4', 'bg:d2d4'])
    expect(f.log.filter((l) => l.startsWith('position'))).toEqual(['position fen BG', 'position fen FG', 'position fen BG'])
  })
  it('bricht Aufträge ab, ohne die Schlange zu blockieren', async () => {
    const f = fake()
    const e = new UciEngine(() => f.io)
    const ac = new AbortController()
    const a = e.analyse({ fen: 'A', signal: ac.signal })
    await tick()
    ac.abort()
    await expect(a).rejects.toThrow('Abgebrochen')
    const b = e.analyse({ fen: 'B' })
    await tick()
    f.finish('c2c4')
    expect((await b).best).toBe('c2c4')
  })
})
