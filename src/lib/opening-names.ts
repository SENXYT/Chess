import { posKey, START_FEN, tryMove } from './chess'

type Names = Record<string, [string, string]>
let names: Promise<Names> | null = null
export function loadNames(): Promise<Names> {
  if (!names) {
    names = fetch(new URL('data/openings.json', document.baseURI)).then((r) => {
      if (!r.ok) throw new Error('Eröffnungsnamen fehlen')
      return r.json() as Promise<Names>
    })
    names.catch(() => (names = null))
  }
  return names
}

const GERMAN: [RegExp, string][] = [
  [/^Scotch Game/, 'Schottisch'], [/^Italian Game/, 'Italienisch'], [/^Ruy Lopez/, 'Spanisch'], [/^Caro-Kann Defense/, 'Caro-Kann'],
  [/^Queen's Gambit Declined/, 'Abgelehntes Damengambit'], [/^Queen's Gambit Accepted/, 'Angenommenes Damengambit'], [/^Queen's Gambit/, 'Damengambit'],
  [/^King's Indian Defense/, 'Königsindisch'], [/^Sicilian Defense/, 'Sizilianisch'], [/^French Defense/, 'Französisch'], [/^Slav Defense/, 'Slawisch'],
  [/^Scandinavian Defense/, 'Skandinavisch'], [/^Petrov's Defense/, 'Russisch'], [/^Philidor Defense/, 'Philidor-Verteidigung'], [/^Pirc Defense/, 'Pirc-Verteidigung'],
  [/^Modern Defense/, 'Moderne Verteidigung'], [/^King's Gambit/, 'Königsgambit'], [/^Vienna Game/, 'Wiener Partie'], [/^English Opening/, 'Englisch'],
  [/^Queen's Pawn Game/, 'Damenbauernspiel'], [/^King's Pawn Game/, 'Königsbauernspiel'], [/^Four Knights Game/, 'Vierspringerspiel'], [/^Bishop's Opening/, 'Läuferspiel'],
  [/^Nimzo-Indian Defense/, 'Nimzoindisch'], [/^Queen's Indian Defense/, 'Damenindisch'], [/^Dutch Defense/, 'Holländisch'], [/^Indian Defense/, 'Indische Verteidigung'], [/^Alekhine Defense/, 'Aljechin-Verteidigung'],
]
export function germanName(n: string): string {
  for (const [re, g] of GERMAN) if (re.test(n)) return g + n.replace(re, '')
  return n
}

/** Letzte benannte Stellung der Partie. */
export async function nameOpening(moves: string[], startFen?: string): Promise<{ eco: string; name: string } | null> {
  if (startFen && startFen !== START_FEN) return null
  const db = await loadNames()
  let fen = START_FEN
  let found: [string, string] | undefined
  for (const san of moves.slice(0, 40)) {
    const m = tryMove(fen, san)
    if (!m) break
    fen = m.after
    found = db[posKey(fen)] ?? found
  }
  return found ? { eco: found[0], name: germanName(found[1]) } : null
}
