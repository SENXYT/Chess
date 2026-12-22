import { useEffect, useState } from 'react'
import { engine, type EngineResult } from '../lib/engine'
import { forColor, type Score } from '../lib/eval'
import { turnOf } from '../lib/chess'

export function useEngineLines(fen: string | null, opts: { nodes?: number; multipv?: number } = {}) {
  const { nodes = 400_000, multipv = 1 } = opts
  const [state, setState] = useState<{ fen: string; result: EngineResult } | null>(null)
  const [error, setError] = useState(false)
  useEffect(() => {
    if (!fen) return
    const ac = new AbortController()
    engine
      .analyse({ fen, nodes, multipv, signal: ac.signal })
      .then((result) => {
        setError(false)
        setState({ fen, result })
      })
      .catch((e: Error) => {
        if (e.name !== 'AbortError') setError(true)
      })
    return () => ac.abort()
  }, [fen, nodes, multipv])
  const result = state && state.fen === fen ? state.result : null
  const top = result?.lines[0]
  const score: Score | null = fen && top ? forColor({ cp: top.cp, mate: top.mate }, turnOf(fen)) : null
  return { result, score, error }
}
