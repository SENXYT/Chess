import { useEffect, useMemo, useState } from 'react'
import { OPENINGS } from '../data/openings'
import { loadReplies, otherReplies, replyKind, replyText, type Replies, type Reply, type ReplyKind } from '../lib/antworten'
import { tryMove, type Color } from '../lib/chess'
import { openingLines, type Line, type Step } from '../lib/repertoire'
import { moveWords } from '../lib/words'
import type { useLinePlayer } from './LinePlayer'
import { Button } from './ui'

const KIND: Record<ReplyKind, { icon: string; text: string; cls: string }> = {
  fehler: { icon: '✕', text: 'Fehler', cls: 'text-bad' },
  schwach: { icon: '!', text: 'nicht so gut', cls: 'text-warn' },
  verloren: { icon: '✕', text: 'verliert auch', cls: 'text-muted' },
  gut: { icon: '✓', text: 'geht auch', cls: 'text-muted' },
}

/** Gibt es für diesen Gegnerzug eine eigene Variante? Zuerst in derselben Eröffnung suchen. */
function coveredBy(line: Line, key: string, san: string): string | null {
  for (const o of [...OPENINGS].filter((x) => x.color === line.color).sort((a, b) => Number(b.id === line.openingId) - Number(a.id === line.openingId))) {
    const l = openingLines(o).find((x) => x.steps.some((s) => !s.mine && s.key === key && s.san === san))
    if (l) return o.id === line.openingId ? l.name : o.name
  }
  return null
}

/** „Und wenn der Gegner anders spielt?“: was in echten Partien sonst noch kommt und was man dagegen tut. `step` ist der Zug des Gegners. */
export function OtherMoves({ line, step, me, player }: { line: Line; step: Step; me: Color; player: ReturnType<typeof useLinePlayer> }) {
  const [all, setAll] = useState<Replies | null>(null)
  const [open, setOpen] = useState(false)
  const [shown, setShown] = useState<Reply | null>(null)
  useEffect(() => {
    let live = true
    loadReplies().then((x) => live && setAll(x)).catch(() => {}) // nur eine Hilfe, das Lernen geht auch ohne
    return () => { live = false }
  }, [])
  const list = useMemo(() => (all && open ? otherReplies(all, step.key, step.san).map((r) => ({ r, m: tryMove(step.fenBefore, r.san)!, own: r.pv ? null : coveredBy(line, step.key, r.san), kind: r.pv ? replyKind(step.fenBefore, r, me) : null })) : []), [all, open, step])
  if (!all || !otherReplies(all, step.key, step.san).length) return null
  if (player.active && shown) {
    const kind = replyKind(step.fenBefore, shown, me)
    return (
      <div aria-live="polite">
        <p className="font-semibold"><span aria-hidden className={KIND[kind].cls}>{KIND[kind].icon} </span>{moveWords(tryMove(step.fenBefore, shown.san)!)}: {KIND[kind].text}</p>
        {replyText(step.fenBefore, shown, me).map((t) => <p key={t}>{t}</p>)}
      </div>
    )
  }
  if (!open) return <Button className="self-start" onClick={() => setOpen(true)}>Und wenn der Gegner anders spielt?</Button>
  const usual = all[step.key]!.find((r) => r.san === step.san)?.share
  return (
    <section aria-label="Andere Züge des Gegners">
      <h2 className="font-semibold">Das spielen Gegner hier auch</h2>
      <p className="text-sm text-muted">{usual ? `${moveWords(tryMove(step.fenBefore, step.san)!)} spielen ${usual} von 100.` : `${moveWords(tryMove(step.fenBefore, step.san)!)} kommt auf diesem Niveau selten vor.`} Gezählt bei Lichess, unter 1300.</p>
      <ul className="mt-1 divide-y divide-line">
        {list.map(({ r, m, own, kind }) => (
          <li key={r.san}>
            {kind ? (
              <button type="button" className="flex min-h-12 w-full items-center gap-3 py-2 text-left hover:bg-sunken" onClick={() => { setShown(r); player.start({ title: 'So geht es dann weiter', fen: step.fenBefore, moves: [r.san, ...r.pv!], max: 8 }) }}>
                <span className="min-w-0 flex-1"><b className="font-semibold">{moveWords(m)}</b> <span className="text-sm text-muted">{r.share} von 100</span></span>
                <span className={`text-sm font-semibold ${KIND[kind].cls}`}><span aria-hidden>{KIND[kind].icon} </span>{KIND[kind].text}</span>
                <span aria-hidden className="text-muted">▶</span>
              </button>
            ) : (
              <p className="py-2"><b className="font-semibold">{moveWords(m)}</b> <span className="text-sm text-muted">{r.share} von 100</span>{own && <span className="block text-sm text-muted">Das lernst du in „{own}“.</span>}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
