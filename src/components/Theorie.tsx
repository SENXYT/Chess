import { useLiveQuery } from 'dexie-react-hooks'
import { useMemo } from 'react'
import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { gameMoves, repertoireLines } from '../lib/analysis'
import { tryMove, type Move } from '../lib/chess'
import { db, type GameRow } from '../lib/db'
import { rememberTheory } from '../lib/openings-store'
import { cardId } from '../lib/repertoire'
import { loadBook, makeTheory, theoryLine, theoryOf, theorySlips, type TheoryResult } from '../lib/theorie'
import { moveWords } from '../lib/words'
import { LearnLine } from './LearnLine'
import { LinkButton, Loading } from './ui'

const loadTheory = async () => makeTheory(await loadBook(), (await repertoireLines()).lines)
/** undefined = lädt noch, null = gerade nicht verfügbar */
const useTheory = () => useLiveQuery(() => loadTheory().catch(() => null), [])

export const openingBase = (g: Pick<GameRow, 'openingName'>) => g.openingName?.split(':')[0] ?? 'Eröffnung'
export const practiceLink = (id: string) => `/partien/${encodeURIComponent(id)}/theorie`

export function useTheoryOf(g: GameRow | null | undefined, moves: Move[]): TheoryResult | null {
  const t = useTheory()
  return useMemo(() => (t && g?.report ? theoryOf(g, moves, t) : null), [t, g?.id, g?.report, moves])
}

/** Übersicht einer Partie: Wer hat die Theorie wo verlassen? */
export function TheoryNote({ g, moves, walk }: { g: GameRow; moves: Move[]; walk: string }) {
  const r = useTheoryOf(g, moves)
  if (!r || r.end === null || r.end === 0) return null
  const { slip, end } = r, first = moves[end]!, no = first.before.split(' ')[5]
  return (
    <section aria-label="Eröffnung" className="border-t border-line pt-4">
      <h2 className="text-lg font-semibold">{openingBase(g)}</h2>
      {slip ? (
        <>
          <p className="mt-0.5">In Zug {no} hast du {slip.learned ? 'etwas anderes gespielt, als du gelernt hast' : 'die Theorie verlassen'}. Üblich ist: <b>{moveWords(tryMove(first.before, slip.san)!)}</b>.{!slip.worse && ' Dein Zug geht aber auch.'}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <LinkButton to={practiceLink(g.id)}>Theorie üben</LinkButton>
            <LinkButton to={`${walk}?zug=${slip.ply + 1}`}>Ansehen</LinkButton>
          </div>
        </>
      ) : <p className="mt-0.5 text-muted">{first.color === g.myColor ? `Ab Zug ${no} bist du deinen eigenen Weg gegangen.` : `Dein Gegner hat in Zug ${no} die Theorie verlassen, nicht du.`}</p>}
    </section>
  )
}

/** Eröffnungen: Wo weiche ich in meinen letzten Partien ab? Gleiche Stellen zählen zusammen. */
export function TheoryFromGames() {
  const list = useLiveQuery(async () => {
    const t = await loadTheory().catch(() => null)
    if (!t) return []
    const games = await db.games.orderBy('at').reverse().filter((g) => g.state === 'done' && !g.startFen).limit(30).toArray()
    return theorySlips(games.map((g) => ({ g, moves: gameMoves(g) })), t).slice(0, 5)
  }, [])
  if (!list?.length) return null
  return (
    <section>
      <h2 className="mb-1 text-xl font-bold">Aus deinen Partien</h2>
      <p className="mb-2 text-muted">Hier hast du die Theorie verlassen.</p>
      <ul className="divide-y divide-line">
        {list.map(({ g, slip, move, times }) => (
          <li key={g.id} className="flex items-center justify-between gap-4 py-3">
            <span className="min-w-0"><b className="font-semibold">{openingBase(g)}, Zug {move.before.split(' ')[5]}</b><br /><span className="text-[0.9375rem] text-muted">Statt {moveWords(move)} besser {moveWords(tryMove(move.before, slip.san)!)}{times > 1 && `, ${times}-mal`}</span></span>
            <LinkButton className="shrink-0" to={practiceLink(g.id)}>Üben<span className="sr-only"> {openingBase(g)}, Zug {move.before.split(' ')[5]}</span></LinkButton>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** Kurz üben: ab der Stelle ansehen, dann vom ersten Zug an aus dem Kopf. */
export function TheoryPage() {
  const { id = '' } = useParams()
  const nav = useNavigate()
  const t = useTheory()
  const g = useLiveQuery(async () => (await db.games.get(id)) ?? null, [id])
  const data = useMemo(() => {
    if (!t || !g?.report) return null
    const moves = gameMoves(g), slip = theoryOf(g, moves, t).slip
    return slip && { slip, line: theoryLine(moves, slip, g.myColor, t, openingBase(g)) }
  }, [t, g?.id, !!g?.report])
  if (t === undefined || g === undefined) return <Loading />
  if (!data) return <Navigate to={g ? `/partien/${encodeURIComponent(id)}` : '/partien'} replace />
  const back = () => (history.length > 1 ? nav(-1) : nav('/eroeffnungen'))
  const { slip, line } = data, step = line.steps[slip.ply]!
  return <LearnLine line={line} from={Math.max(0, slip.ply - 1)} save={(missed) => rememberTheory(line.color, step, missed.has(cardId(line.color, step.key, step.san)))} onDone={back} onExit={back} />
}
