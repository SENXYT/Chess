// Kindprozess: bewertet Stellungen und meldet jede sofort zurück.
import { nodeEngine } from './node-engine'
process.on('message', async ({ fens, nodes }: { fens: string[]; nodes: number }) => {
  const e = nodeEngine()
  for (const fen of fens) {
    const r = await e.analyse({ fen, nodes })
    const l = r.lines[0]
    process.send!({ fen, cp: l?.cp ?? null, mate: l?.mate ?? null, best: r.best, pv: l?.pv ?? [] })
  }
  process.exit(0)
})
