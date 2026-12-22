import { useEffect, useRef, useState } from 'react'
import { tryMove, type Color, type Move } from '../lib/chess'
import { judgeMove, type Verdict } from '../lib/judge'
import { play } from '../lib/sound'

/** Nach einem falschen Zug antwortet der Gegner auf dem Brett. So sieht man, warum der Zug nicht geht. */
export function useRefutation(me: Color) {
  const [state, setState] = useState<{ move: Move; verdict: Verdict | null; reply: Move | null } | null>(null)
  const run = useRef(0)
  const ac = useRef<AbortController | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const clear = () => {
    run.current++
    ac.current?.abort()
    clearTimeout(timer.current)
    setState(null)
  }
  useEffect(() => () => {
    run.current++
    ac.current?.abort()
    clearTimeout(timer.current)
  }, [])

  const show = async (fen: string, move: Move, known?: Verdict) => {
    clear()
    const id = run.current
    setState({ move, verdict: null, reply: null })
    const t0 = performance.now()
    ac.current = new AbortController()
    let v = known
    try {
      v ??= await judgeMove(fen, move, me, ac.current.signal)
    } catch {
      return // abgebrochen oder ohne Engine: Der Zug bleibt einfach als falsch stehen
    }
    if (id !== run.current) return
    const verdict = v
    const reply = v.reply[0] ? tryMove(move.after, v.reply[0]) : null
    timer.current = setTimeout(() => {
      setState({ move, verdict, reply })
      if (reply) play(reply.captured ? 'capture' : 'move')
    }, Math.max(0, 750 - (performance.now() - t0)))
  }
  const r = state?.reply
  return {
    state,
    show,
    clear,
    board: state
      ? {
          fen: r ? r.after : state.move.after,
          lastMove: (r ? [r.from, r.to] : [state.move.from, state.move.to]) as [string, string],
          arrows: r ? [{ from: r.from, to: r.to, color: 'red' as const }] : [],
          marks: r ? undefined : { [state.move.to]: 'bad' as const },
        }
      : null,
  }
}
