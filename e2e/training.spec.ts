import { readdirSync, readFileSync } from 'node:fs'
import { expect, test, type Page } from '@playwright/test'
import { Chess, tryMove, type Color } from '../src/lib/chess'
import { threats } from '../src/components/HangingDrill'
import { loosePieces } from '../src/lib/facts'
import { expectFen, fenOf, move, swReady, tap } from './helpers'

// Echte Aufgaben: Stellung nach dem gegnerischen Zug → Lösung
const book = new Map<string, string[]>()
const place = (fen: string) => fen.split(' ').slice(0, 2).join(' ')
for (const f of readdirSync('public/puzzles').filter((x) => /^r\d+/.test(x)))
  for (const [, fen, moves] of JSON.parse(readFileSync(`public/puzzles/${f}`, 'utf8')) as [string, string, string][]) {
    const m = moves.split(' ')
    const start = tryMove(fen, m[0]!)!
    book.set(place(start.after), m.slice(1))
  }

async function play(page: Page, uci: string) {
  await move(page, uci)
  if (uci[4]) await page.getByRole('button', { name: { q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer' }[uci[4]]! }).click()
}
/** Wartet auf die Aufgabenstellung und löst sie (oder macht absichtlich einen Fehler). */
async function solve(page: Page, right = true) {
  await expect(page.getByText(/Du bist mit (Weiß|Schwarz) am Zug/)).toBeVisible()
  let fen = (await fenOf(page))!
  const sol = book.get(place(fen))!
  expect(sol, fen).toBeTruthy()
  if (!right) {
    await page.getByRole('button', { name: 'Lösung zeigen' }).click()
    await page.getByRole('button', { name: 'Weiter', exact: true }).click()
    return
  }
  for (let i = 0; i < sol.length; i += 2) {
    await play(page, sol[i]!)
    fen = tryMove(fen, sol[i]!)!.after
    if (sol[i + 1]) {
      fen = tryMove(fen, sol[i + 1]!)!.after
      await expectFen(page, place(fen))
    }
  }
  await expect(page.getByText('Gelöst')).toBeVisible()
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
}

test('Erster Start: Einstufung, dann eine Trainingseinheit mit Unterbrechung', async ({ page }) => {
  test.setTimeout(110_000)
  await page.goto('./')
  await expect(page.getByText('Willkommen beim Schach-Trainer')).toBeVisible()
  await page.getByRole('radio', { name: '10 Min.' }).click()
  await page.getByRole('button', { name: 'Aufgaben starten' }).click()
  for (let i = 1; i <= 15; i++) {
    await expect(page.getByText(`${i} / 15`)).toBeVisible()
    await solve(page, i % 4 !== 0)
    if (i === 3) await page.reload() // mittendrin schließen verliert nichts
  }
  await expect(page.getByText(/Deine Taktikwertung startet bei/)).toBeVisible()
  await page.getByRole('button', { name: 'Zum heutigen Training' }).click()
  await page.getByRole('button', { name: 'Training starten' }).click()
  let trained = false
  for (let n = 0; n < 8; n++) {
    await expect(page.getByText(/Warum heute:|Training geschafft/)).toBeVisible()
    if (await page.getByText('Training geschafft').count()) break
    if (!(await page.getByRole('heading', { name: /^Taktik/ }).count())) {
      await page.getByRole('button', { name: 'Diesen Block auslassen' }).click()
      await page.waitForTimeout(300)
      continue
    }
    trained = true
    await page.getByRole('button', { name: 'Los geht’s' }).click()
    const total = Number((await page.getByText(/^1 \/ \d+$/).innerText()).split('/')[1])
    await solve(page)
    await expect(page.getByText(`2 / ${total}`)).toBeVisible()
    await page.goto('./#/')
    await page.reload()
    await page.getByRole('button', { name: 'Training fortsetzen' }).click()
    await page.getByRole('button', { name: 'Los geht’s' }).click()
    await expect(page.getByText(`1 / ${total - 1}`)).toBeVisible() // eine ist schon erledigt
    for (let k = 1; k < total; k++) await solve(page)
  }
  expect(trained).toBe(true)
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByText('Für heute geschafft')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Für heute geschafft')).toBeVisible()
})

test('Nicht gelöste Aufgabe kommt nach drei Tagen wieder, vorher nicht', async ({ page }) => {
  const now = new Date('2026-03-10T18:00:00')
  await page.clock.install({ time: now })
  await page.goto('./#/taktik/ueben?motiv=mateIn1')
  await page.clock.runFor(1000)
  await expect(page.getByText(/Du bist mit (Weiß|Schwarz) am Zug/)).toBeVisible()
  await page.getByRole('button', { name: 'Hinweis: Motiv' }).click()
  await expect(page.getByText('Motiv: Matt in 1')).toBeVisible()
  await page.getByRole('button', { name: 'Hinweis: Figur' }).click()
  await page.getByRole('button', { name: 'Hinweis: Zug' }).click()
  const fen = (await fenOf(page))!
  await play(page, book.get(place(fen))![0]!)
  await expect(page.getByText('Gelöst')).toBeVisible()
  await page.goto('./#/taktik')
  await expect(page.getByText('Deine Taktikwertung')).toBeVisible()
  const again = page.getByRole('link', { name: 'Nicht gelöste noch einmal' })
  await page.clock.setSystemTime(new Date('2026-03-12T08:00:00'))
  await page.reload()
  await expect(page.getByText('Deine Taktikwertung')).toBeVisible()
  await expect(again).toHaveCount(0)
  await page.clock.setSystemTime(new Date('2026-03-13T08:00:00'))
  await page.reload()
  await again.click()
  await page.clock.runFor(1000)
  await expectFen(page, place(fen))
})

test('Training im Flugmodus', async ({ page, context }) => {
  await page.goto('./#/start')
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
  await swReady(page)
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('aufgaben-v1')).keys()).length), { timeout: 30_000 }).toBeGreaterThanOrEqual(5)
  await context.setOffline(true)
  await page.goto('./#/taktik/ueben')
  await page.reload()
  for (let i = 0; i < 2; i++) await solve(page)
  await page.goto('./#/taktik/haengend')
  await expect(page.getByText('1 / 10')).toBeVisible()
  await page.goto('./#/taktik/zeit?min=3')
  await expect(page.locator('.board').first()).toBeVisible()
})

/** Beantwortet Frage 1 und 2 aus der Stellung und spielt dann einen Zug, der weder schlägt noch Schach gibt. */
test('Drei Fragen: alles Ungedeckte zählt, Eingebautes ist freiwillig, jeder Zug wird angenommen', async ({ page }) => {
  await page.goto('./#/taktik/patzer')
  await expect(page.getByText('1. Welche deiner Figuren kann der Gegner schlagen?')).toBeVisible()
  const fen = (await fenOf(page))!
  const me = fen.split(' ')[1] as Color
  // Eine gegnerische Figur zählt hier nicht als Antwort
  const foe = new Chess(fen).board().flat().find((p) => p && p.color !== me)!
  await tap(page, foe.square)
  await expect(page.getByText('Diese Figur gehört dem Gegner.')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Keine davon' })).toBeVisible()
  for (const t of threats(fen, me)) await tap(page, t.square)
  await page.getByRole('button', { name: /^Prüfen|^Keine davon/ }).click()
  await expect(page.getByText('✓Genau')).toBeVisible()
  await page.getByRole('button', { name: 'Nächste Frage' }).click()
  await expect(page.getByText('2. Welche gegnerischen Figuren sind ungedeckt?')).toBeVisible()
  for (const x of loosePieces(fen, me === 'w' ? 'b' : 'w')) if (x.reach !== 'eingebaut') await tap(page, x.square)
  await page.getByRole('button', { name: /^Prüfen|^Alles ist gedeckt/ }).click()
  await expect(page.getByText('✓Genau')).toBeVisible()
  await page.getByRole('button', { name: 'Nächste Frage' }).click()
  await expect(page.getByText('3. Was ist dein bester Zug?')).toBeVisible()
  const quiet = new Chess(fen).moves({ verbose: true }).find((m) => !m.captured && !m.promotion && !/[+#]/.test(m.san))!
  await move(page, quiet.from + quiet.to)
  await expect(page.getByText(/Nicht der beste Zug|Bester Zug gefunden/)).toBeVisible()
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(page.getByText('2 / 5')).toBeVisible()
})
