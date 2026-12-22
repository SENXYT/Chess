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
  await expect(page.getByText('Auch gut, aber nicht in deinem Repertoire.')).toBeVisible({ timeout: 20_000 })
  // 1. g4 ist schlecht
  await move(page, 'g2g4')
  await expect(page.getByText('Passt hier nicht: Bauer nach g4')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('1 / 9')).toBeVisible()
  await move(page, 'e2e4')
  await expect(page.getByText('Richtig: Bauer nach e4')).toBeVisible()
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
  await expect(page.getByText('Du bist am Zug')).toBeVisible({ timeout: 20_000 })
})
