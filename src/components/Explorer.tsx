import { useEffect, useState } from 'react'
import { tryMove } from '../lib/chess'
import { moveWords } from '../lib/words'
import { useSettings } from '../lib/settings'
import { Panel } from './ui'

interface Move { uci: string; san: string; white: number; draws: number; black: number }
interface Reply { moves: Move[] }

/** Freiwillige Eröffnungsstatistik (nur mit eigenem Lichess-Schlüssel, nur online). */
export function Explorer({ fen, onPlay }: { fen: string; onPlay: (san: string) => void }) {
  const key = useSettings()?.explorerToken
  const [st, setSt] = useState<{ moves: Move[] } | { error: string } | null>(null)
  useEffect(() => {
    if (!key) return
    setSt(null)
    const ac = new AbortController()
    // Beim schnellen Blättern nicht jede Stellung abfragen
    const t = setTimeout(async () => {
      try {
        const q = new URLSearchParams({ variant: 'standard', fen, speeds: 'blitz,rapid,classical', ratings: '0,1000', moves: '8', topGames: '0', recentGames: '0' })
        const res = await fetch(`https://explorer.lichess.ovh/lichess?${q}`, { headers: { Authorization: `Bearer ${key}` }, signal: ac.signal })
        if (res.status === 401) return setSt({ error: 'Lichess nimmt den Schlüssel nicht an. Prüfe ihn in den Einstellungen.' })
        if (!res.ok) return setSt({ error: `Lichess meldet einen Fehler (${res.status}).` })
        setSt({ moves: ((await res.json()) as Reply).moves })
      } catch {
        if (!ac.signal.aborted) setSt({ error: 'Gerade nicht erreichbar.' })
      }
    }, 400)
    return () => {
      clearTimeout(t)
      ac.abort()
    }
  }, [fen, key])
  if (!key) return null
  const n = (m: Move) => m.white + m.draws + m.black
  return (
    <Panel title="So spielen andere" aside="Lichess, bis etwa 1200">
      {!st ? <p className="text-muted">Wird geladen …</p> : 'error' in st ? <p className="text-muted">{st.error}</p> : st.moves.length === 0 ? <p className="text-muted">Zu dieser Stellung gibt es keine Partien.</p> : (
        <table className="w-full text-left">
          <thead className="text-sm text-muted"><tr><th className="font-normal">Zug</th><th className="text-right font-normal">Partien</th><th className="text-right font-normal">Weiß gewinnt</th><th className="text-right font-normal">Schwarz</th></tr></thead>
          <tbody>
            {st.moves.map((m) => (
              <tr key={m.uci} className="border-t border-line">
                <td><button className="min-h-11 font-bold text-accent underline" onClick={() => onPlay(m.san)}>{moveWords(tryMove(fen, m.san)!)}</button></td>
                <td className="text-right tabular-nums">{n(m).toLocaleString('de-DE')}</td>
                <td className="text-right tabular-nums">{Math.round((m.white / n(m)) * 100)} %</td>
                <td className="text-right tabular-nums">{Math.round((m.black / n(m)) * 100)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Panel>
  )
}
