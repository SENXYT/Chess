import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { Crop } from '../components/Crop'
import { Loading, Page } from '../components/ui'
import { ENDSPIEL, EROEFFNUNG, FEHLER, FELD, GABEL, HAENGT, type Picture } from '../data/bilder'
import { ENDGAMES } from '../data/endgames'
import { db } from '../lib/db'
import { isDone, solvedPositions } from '../lib/endgames-store'
import { loadRepertoire } from '../lib/openings-store'
import { mistakePicture } from '../lib/picture'
import { currentRating } from '../lib/rating'
import { isKnown } from '../lib/repertoire'
import { getSettings } from '../lib/settings'
import { dueCards } from '../lib/srs'

/** Alles zum Üben auf einen Blick. Jeder Bereich zeigt eine Stellung, um die es dort geht, und deinen Stand. */
export default function Practice() {
  const d = useLiveQuery(async () => {
    const rep = await loadRepertoire()
    const lines = rep.openings.filter((o) => o.mode !== 'aus').flatMap((o) => o.lines)
    const solved = solvedPositions(await db.endgameResults.toArray())
    const own = await dueCards(['mistake'])
    const best = (await db.kv.where('key').startsWith('felder:').toArray()).map((r) => (r.value as { hits: number }).hits)
    return {
      rating: Math.round((await currentRating((await getSettings()).startRating)).rating),
      due: (await dueCards(['puzzle'])).length,
      known: lines.filter(isKnown).length,
      lines: lines.length,
      endgames: ENDGAMES.filter((e) => isDone(e, solved)).length,
      mistakes: await db.cards.where('kind').equals('mistake').count(),
      mistake: mistakePicture(own[0] ?? (await db.cards.where('kind').equals('mistake').first())),
      squares: best.length ? Math.max(...best) : null,
    }
  }, [])
  if (!d) return <Loading />

  const small = (to: string, title: string, state: string, picture: Picture, view?: [number, number]) => (
    <Link to={to} className="group block">
      <Crop picture={picture} view={view} className="rounded-xl transition group-hover:brightness-105" />
      <span className="mt-2.5 block text-[1.0625rem] font-semibold leading-snug">{title}</span>
      <span className="block text-[0.9375rem] leading-snug text-muted">{state}</span>
    </Link>
  )
  return (
    <Page title="Üben">
      <div className="mx-auto grid max-w-lg grid-cols-2 gap-x-3.5 gap-y-7 lg:max-w-none lg:grid-cols-4 lg:gap-x-6 lg:gap-y-9">
        <Link to="/taktik" className="group col-span-2 block lg:row-span-2">
          <Crop picture={GABEL} view={[0, 0]} cols={5} rows={3} className="rounded-xl transition group-hover:brightness-105 lg:hidden!" />
          <Crop picture={GABEL} view={[0, 0]} cols={5} rows={4} className="hidden! rounded-xl transition group-hover:brightness-105 lg:block!" />
          <span className="mt-2.5 block text-xl font-semibold leading-snug">Taktik</span>
          <span className="block text-muted">{d.due > 0 ? `${d.due} ${d.due === 1 ? 'Aufgabe wartet' : 'Aufgaben warten'} auf dich` : `Deine Wertung: ${d.rating}`}</span>
        </Link>
        {small('/eroeffnungen', 'Eröffnungen', d.lines ? `${d.known} von ${d.lines} gelernt` : 'Such dir eine aus', EROEFFNUNG, [2, 2])}
        {small('/endspiele', 'Endspiele', `${d.endgames} von ${ENDGAMES.length} geschafft`, ENDSPIEL, [4, 0])}
        {small('/taktik/patzer', 'Patzer-Check', 'Drei Fragen je Zug', HAENGT, [4, 3])}
        {small('/ueben/fehler', 'Eigene Fehler', d.mistakes ? `${d.mistakes} ${d.mistakes === 1 ? 'Stellung' : 'Stellungen'}` : 'Aus deinen Partien', d.mistake ?? FEHLER, d.mistake ? undefined : [4, 3])}
        <Link to="/taktik/felder" className="group col-span-2 flex items-center gap-4">
          <span className="w-22 shrink-0"><Crop picture={FELD} view={[2, 1]} cols={4} rows={4} className="rounded-xl transition group-hover:brightness-105" /></span>
          <span>
            <span className="block text-[1.0625rem] font-semibold">Felder finden</span>
            <span className="block text-[0.9375rem] text-muted">{d.squares === null ? 'Dauert eine Minute' : `Bestwert: ${d.squares} von 20`}</span>
          </span>
        </Link>
      </div>
    </Page>
  )
}
