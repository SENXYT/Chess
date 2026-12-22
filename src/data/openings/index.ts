import { plain } from '../../lib/words'
import type { OpeningDef } from './types'
import { schottisch } from './schottisch'
import { london } from './london'
import { caroKann } from './caro-kann'
import { dgAbgelehnt } from './damengambit-abgelehnt'
import { italienisch, koenigsindisch } from './bekannt'
import { damengambit, spanisch } from './spaeter-weiss'
import { franzoesisch, offen, sizilianisch, slawisch } from './spaeter-schwarz'

export type { LineDef, OpeningDef } from './types'
/** Die Texte sind mit Kurzschrift geschrieben (Sf3), gezeigt werden ganze Worte (Springer f3). */
const readable = (o: OpeningDef): OpeningDef => ({
  ...o,
  short: plain(o.short), idea: plain(o.idea), myPlans: o.myPlans.map(plain), theirPlans: o.theirPlans.map(plain),
  structure: { ...o.structure, text: plain(o.structure.text) },
  traps: o.traps.map((t) => ({ ...t, title: plain(t.title), text: plain(t.text) })),
  lines: o.lines.map((l) => ({ ...l, name: plain(l.name), when: plain(l.when), moves: l.moves.replace(/\{[^}]*\}/g, plain) })),
})
export const OPENINGS: OpeningDef[] = [schottisch, london, caroKann, dgAbgelehnt, italienisch, koenigsindisch, spanisch, damengambit, sizilianisch, franzoesisch, offen, slawisch].map(readable)
export const openingById = (id: string) => OPENINGS.find((o) => o.id === id)
