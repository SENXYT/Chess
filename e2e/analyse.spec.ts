import { expect, test } from '@playwright/test'
import { drag, expectFen, move, swReady } from './helpers'

test('Züge per Tippen und Ziehen, Rochade, Bewertung', async ({ page }) => {
  await page.goto('./#/analyse')
  await move(page, 'e2e4')
  await expectFen(page, '4P3/8/PPPP1PPP')
  await drag(page, 'e7e5')
  await expectFen(page, 'pppp1ppp/8/4p3')
  for (const m of ['g1f3', 'b8c6', 'f1c4', 'f8c5']) await move(page, m)
  await move(page, 'e1g1')
  await expectFen(page, 'RNBQ1RK1')
  await expect(page.getByText('Beste Züge')).toBeVisible()
  await expect(page.locator('ol li').first()).toContainText(/\d/, { timeout: 20_000 })
})

test('Umwandlung mit Auswahl', async ({ page }) => {
  await page.goto('./#/analyse?fen=' + encodeURIComponent('8/P6k/8/8/8/8/8/K7 w - - 0 1'))
  await move(page, 'a7a8')
  await page.getByRole('button', { name: 'Springer' }).click()
  await expectFen(page, 'N7/7k')
})

test('läuft ohne Internet samt Stockfish', async ({ page, context }) => {
  await page.goto('./')
  await swReady(page)
  await context.setOffline(true)
  await page.reload()
  await page.goto('./#/analyse')
  await expect(page.locator('ol li').first()).toContainText(/\d/, { timeout: 20_000 })
})
