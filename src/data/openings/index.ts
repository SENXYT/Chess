import type { OpeningDef } from './types'
import { schottisch } from './schottisch'
import { london } from './london'
import { caroKann } from './caro-kann'
import { dgAbgelehnt } from './damengambit-abgelehnt'
import { italienisch, koenigsindisch } from './bekannt'
import { damengambit, spanisch } from './spaeter-weiss'
import { franzoesisch, offen, sizilianisch, slawisch } from './spaeter-schwarz'

export type { LineDef, OpeningDef } from './types'
export const OPENINGS: OpeningDef[] = [schottisch, london, caroKann, dgAbgelehnt, italienisch, koenigsindisch, spanisch, damengambit, sizilianisch, franzoesisch, offen, slawisch]
export const openingById = (id: string) => OPENINGS.find((o) => o.id === id)
