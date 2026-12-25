import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { COACHES } from '../src/data/coaches'
import { FACTS } from '../src/data/stimmen-saetze'
import { tryMove } from '../src/lib/chess'
import { explainGood, explainMistake } from '../src/lib/explain'
import { recordingList, speechOf, spokenForm, withoutRepeats } from '../src/lib/stimme'
import type { PackedPuzzle } from '../src/lib/puzzles'

const SILENT = /^(Der Gegner drohte|Du drohtest|Es beginnt mit|Der Gegner antwortet|Du kannst antworten): /

describe('Stimme', () => {
  it('hat für die Erklärungen echter Aufgaben gesprochene Sätze', () => {
    const miss = new Map<string, number>()
    let all = 0
    for (const f of ['r0500', 'r1100']) {
      const set = JSON.parse(readFileSync(`public/puzzles/${f}.json`, 'utf8')) as PackedPuzzle[]
      for (const [, fen, line] of set.slice(0, 90)) {
        const pv = line.split(' ')
        const first = tryMove(fen, pv[0]!)!
        const texts = [
          ...explainGood(first.after, pv.slice(1)),
          ...explainMistake({ fen, played: pv[0]!, bestPv: [], replyPv: pv.slice(1), before: { cp: 0, mate: null }, after: { cp: -500, mate: null } }).text,
        ]
        for (const s of texts.join(' ').split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/)) {
          if (!s || SILENT.test(s)) continue
          all++
          if (!spokenForm(s)) miss.set(s, (miss.get(s) ?? 0) + 1)
        }
      }
    }
    const n = [...miss.values()].reduce((a, b) => a + b, 0)
    expect(all).toBeGreaterThan(250)
    expect(n / all, JSON.stringify([...miss].slice(0, 15), null, 1)).toBeLessThan(0.03)
  }, 20_000)
  it('lässt Feldnamen und Prozente weg, ändert aber nicht die Aussage', () => {
    expect(spokenForm('Der Gegner kann deine Dame auf h7 mit dem Turm schlagen.')).toBe('Der Gegner kann deine Dame schlagen.')
    expect(spokenForm('Danach kann der Gegner in 5 Zügen mattsetzen: Dame nach h4, Schach ist der Anfang.')).toBe('Danach kann der Gegner in mehreren Zügen mattsetzen.')
    expect(spokenForm('Gut: Bauer nach g6')).toBeNull()
    for (const f of FACTS) expect(f).not.toMatch(/\b[a-h][1-8]\b|\d|%/)
  })
  it('spricht erst den Spruch, dann die Gründe, und nichts doppelt', () => {
    const text = '✕ Das hilft nicht: Dame nach h7\nElementar.\nDer Gegner kann deine Dame auf h7 mit dem Turm schlagen. Sie ist nicht gedeckt.\nSie ist nicht gedeckt.'
    expect(speechOf('sherlock', text)).toEqual(['Elementar.', 'Der Gegner kann deine Dame schlagen.', 'Sie ist nicht gedeckt.'])
  })
  it('sagt von selbst nichts zweimal kurz hintereinander, schweigt aber nie ganz', () => {
    expect(withoutRepeats(['Elementar.', 'Das ist Schachmatt.'], ['Das ist Schachmatt.'])).toEqual(['Elementar.'])
    expect(withoutRepeats(['Das ist Schachmatt.'], ['Das ist Schachmatt.'])).toEqual(['Das ist Schachmatt.'])
  })
  it('kennt für jeden Coach alle nötigen Aufnahmen ohne Doppelte', () => {
    for (const c of COACHES) {
      const l = recordingList(c.id)
      expect(new Set(l).size).toBe(l.length)
      expect(l.length).toBeGreaterThan(FACTS.length + 50)
    }
  })
})
