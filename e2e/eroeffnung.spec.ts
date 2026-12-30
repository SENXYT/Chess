import { expect, test, type Page } from '@playwright/test'
import { expectFen, move } from './helpers'
import { openingById } from '../src/data/openings'
import { openingLines } from '../src/lib/repertoire'

const line = openingLines(openingById('schottisch')!)[0]!

async function learn(page: Page) {
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  for (const round of [1, 2]) {
    for (const s of line.steps) {
      if (s.mine) await move(page, s.uci)
      await expectFen(page, s.fenAfter.split(' ')[0] + ' ')
    }
    if (round === 1) await page.getByRole('button', { name: 'Aus dem Kopf spielen' }).click()
  }
  await expect(page.getByText('Variante gelernt')).toBeVisible()
}

test('Variante lernen, abfragen, Fehler wird erneut gefragt', async ({ page }) => {
  await learn(page)
  await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByText('wird gefestigt').first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('wird gefestigt').first()).toBeVisible()
  await page.getByRole('link', { name: /Abfragen/ }).click()
  await expect(page.getByText('1 / 8')).toBeVisible()
  await page.waitForTimeout(600)
  // 1. d4 gehört zum Londoner System – kein Fehler
  await move(page, 'd2d4')
  await expect(page.getByText('Das spielst du in „Londoner System“')).toBeVisible()
  // 1. c4 ist gut, aber nicht im Repertoire
  await move(page, 'c2c4')
  await expect(page.getByText('Auch gut. In dieser Eröffnung spielst du hier aber einen anderen Zug.')).toBeVisible({ timeout: 20_000 })
  // 1. g4 ist schlecht
  await move(page, 'g2g4')
  await expect(page.getByText('Passt hier nicht: Bauer nach g4')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('1 / 9')).toBeVisible()
  await move(page, 'e2e4')
  await expect(page.getByText('Richtig: Bauer nach e4')).toBeVisible()
  await expect(page.getByText('2 / 9')).toBeVisible()
})

test('eigene Variante anlegen und als PGN speichern', async ({ page }) => {
  await page.goto('./#/eroeffnungen/london/bearbeiten/neu')
  for (const m of ['d2d4', 'g8f6', 'c1f4', 'c7c5', 'e2e3']) await move(page, m)
  await page.getByLabel('Name').fill('Mein Versuch')
  await page.getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Mein Versuch')).toBeVisible()
  const dl = page.waitForEvent('download')
  await page.getByRole('button', { name: 'PGN speichern' }).click()
  const text = (await import('node:fs')).readFileSync(await (await dl).path(), 'utf8')
  expect(text).toContain('Mein Versuch')
  expect(text).toMatch(/1\. d4 .*Nf6 2\. Bf4/)
  await page.getByLabel('PGN-Datei').setInputFiles({ name: 'x.pgn', mimeType: 'text/plain', buffer: Buffer.from('[Event "Test"]\n\n1. d4 d5 2. Bf4 c5 (2... Bf5 3. e3) 3. e3 *') })
  await expect(page.getByText('2 Varianten hinzugefügt')).toBeVisible()
})

test('Ernstfall: Partie gegen den Computer beginnt mit Theorie', async ({ page }) => {
  await learn(page)
  await page.goto('./#/eroeffnungen/schottisch/ernstfall')
  await expect(page.getByText('Ernstfall: Schottisch')).toBeVisible()
  await move(page, 'e2e4')
  await expect(page.getByText('Gelernter Zug: Bauer nach e4')).toBeVisible()
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
})

test('selbst angeben, was man schon kann, und von vorn anfangen', async ({ page }) => {
  await page.goto('./#/eroeffnungen')
  await expect(page.getByText('Als Nächstes neu:')).toContainText('Schottisch')
  await page.getByRole('link', { name: 'Eröffnungen auswählen' }).click()
  const pick = (name: string, mode: string) => page.getByRole('radiogroup', { name, exact: true }).getByRole('radio', { name: mode }).click()
  await pick('Schottisch', 'Kann ich')
  await pick('Königsindisch', 'Lernen')
  for (const o of ['Londoner System', 'Caro-Kann', 'Abgelehntes Damengambit']) await pick(o, 'Später')
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByText('Welche Eröffnungen kannst du schon?')).toHaveCount(0)
  await expect(page.getByText('Als Nächstes neu:')).toContainText('Königsindisch')
  await expect(page.getByRole('heading', { name: 'Das kannst du schon' })).toBeVisible()
  await page.reload()
  await page.getByRole('link', { name: 'Schottisch' }).click()
  await expect(page.getByText('kannst du', { exact: true }).first()).toBeVisible()
  await page.getByRole('button', { name: 'Schottisch neu anfangen' }).click()
  await page.getByRole('button', { name: 'Ja, von vorn anfangen' }).click()
  await expect(page.getByRole('radio', { name: 'Lernen' })).toHaveAttribute('aria-checked', 'true')
  await expect(page.getByRole('link', { name: /^Lernen: / })).toBeVisible()
  // Beim Lernen selbst: Variante überspringen, die man schon kennt
  await page.getByRole('link', { name: /^Lernen: / }).click()
  await page.getByRole('button', { name: 'Diese Variante kann ich schon' }).click()
  await expect(page.getByText('kannst du', { exact: true })).toHaveCount(1)
})

test('Und wenn der Gegner anders spielt? Beim Lernen ansehen, danach die Fehler selbst bestrafen', async ({ page }) => {
  // Feste Daten, damit der Test nicht von der nächsten Zählung abhängt
  const nach2Sf3 = 'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -'
  await page.route('**/data/antworten.json', (r) => r.fulfill({ json: { [nach2Sf3]: [
    { san: 'Nc6', share: 50 },
    { san: 'a6', share: 12, before: { cp: -30, mate: null }, after: { cp: -150, mate: null }, pv: ['f3e5', 'd7d6', 'e5f3', 'g8f6'] },
    { san: 'd6', share: 20, before: { cp: -30, mate: null }, after: { cp: -60, mate: null }, pv: ['d2d4', 'e5d4', 'f3d4', 'g8f6'], normal: true },
  ] } }))
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await expect(page.getByText('Spiele: Bauer nach e4')).toBeVisible()
  await expect(page.getByRole('button', { name: 'Und wenn der Gegner anders spielt?' })).toHaveCount(0)
  await move(page, 'e2e4')
  await expect(page.getByText('Spiele: Springer nach f3')).toBeVisible()
  await move(page, 'g1f3')
  await expect(page.getByText('Spiele: Bauer nach d4')).toBeVisible()
  await page.getByRole('button', { name: 'Und wenn der Gegner anders spielt?' }).click()
  await expect(page.getByText('Springer nach c6 spielen 50 von 100.', { exact: false })).toBeVisible()
  await expect(page.getByRole('button', { name: /Bauer nach d6.*geht auch/ })).toBeVisible()
  await page.getByRole('button', { name: /Bauer nach a6.*Fehler/ }).click()
  await expect(page.getByText('Du kannst den gegnerischen Bauern auf e5', { exact: false })).toBeVisible()
  await expect(page.getByText('So geht es dann weiter')).toBeVisible()
  // Nach dem Schließen geht das Lernen an derselben Stelle weiter
  await page.getByRole('button', { name: 'Vorführung schließen' }).click()
  await expect(page.getByRole('button', { name: /Bauer nach d6.*geht auch/ })).toBeVisible()
  await move(page, 'd2d4')
  await expect(page.getByText('Das spielen Gegner hier auch')).toHaveCount(0)

  await page.goto('./#/eroeffnungen/schottisch')
  await expect(page.getByRole('link', { name: 'Fehler des Gegners bestrafen' })).toHaveCount(0)
  await page.getByText('Kernvarianten').waitFor()
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await page.getByRole('button', { name: 'Diese Variante kann ich schon' }).click()
  await page.getByRole('link', { name: 'Fehler des Gegners bestrafen' }).click()
  await expect(page.getByText('Fehler vom Gegner. Wie bestrafst du ihn?')).toBeVisible()
  await page.waitForTimeout(1200)
  await move(page, 'f3e5')
  await expect(page.getByText('Richtig: Springer schlägt', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(page.getByText('1 von 1 bestraft')).toBeVisible()
})
