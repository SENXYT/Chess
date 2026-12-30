import { expect, test, type Page } from '@playwright/test'
import { Chess } from '../src/lib/chess'
import { expectFen, fenOf, move, tap } from './helpers'

async function ready(page: Page, minutes = '20 Min.') {
  await page.goto('./#/start')
  await page.getByRole('radio', { name: minutes }).click()
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
}
/** Lässt Blöcke des Tagesplans aus, bis `until` dran ist. */
async function skip(page: Page, until: string) {
  await page.goto('./#/')
  await page.getByRole('button', { name: 'Training starten' }).click()
  for (let n = 0; n < 9; n++) {
    await expect(page.getByText(/Warum heute:|Heute alles ausgelassen/)).toBeVisible()
    if (await page.getByRole('heading', { name: until }).count()) return
    await page.getByRole('button', { name: 'Diesen Block auslassen' }).click()
    await page.waitForTimeout(300)
  }
}

test('Analysebrett mit Statistik von Lichess: Der nächste Zug lässt die Seite nicht abstürzen', async ({ page }) => {
  const reply = (uci: string, san: string) => ({ json: { moves: [{ uci, san, white: 6, draws: 1, black: 3 }] } })
  await page.route('https://explorer.lichess.ovh/**', (r) => r.fulfill(new URL(r.request().url()).searchParams.get('fen')?.includes(' w ') ? reply('e2e4', 'e4') : reply('e7e5', 'e5')))
  await page.goto('./#/einstellungen')
  await page.getByLabel('Lichess-Schlüssel').fill('lip_test')
  await page.goto('./#/analyse')
  await page.getByRole('button', { name: 'Bauer nach e4', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Bauer nach e5', exact: true })).toBeVisible()
  await expectFen(page, '4P3/8/PPPP1PPP')
})

test('Am nächsten Morgen steht der neue Tag da, auch wenn die App offen geblieben ist', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-03-10T18:00:00') })
  await page.clock.resume()
  await ready(page)
  await skip(page, 'Heute alles ausgelassen')
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByRole('heading', { name: 'Heute ausgelassen' })).toBeVisible() // nichts geübt, also auch nichts geschafft
  await page.clock.setSystemTime(new Date('2026-03-11T08:00:00'))
  await page.evaluate(() => window.dispatchEvent(new Event('focus')))
  await expect(page.getByRole('heading', { name: 'Heute', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible()
})

test('Partie im Tagesplan zählt, auch wenn man danach nicht auf „Weiter im Training“ tippt', async ({ page }) => {
  await ready(page, '40 Min.')
  await skip(page, 'Partie gegen den Computer')
  await page.getByRole('button', { name: 'Los geht’s' }).click()
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  await expect(page.getByRole('button', { name: 'Weiter im Training' })).toBeVisible()
  await page.getByRole('button', { name: 'Partie verlassen' }).click()
  await expect(page.getByRole('heading', { name: 'Für heute geschafft' })).toBeVisible()
})

test('Aufgeben, während der Coach noch prüft: Die Partie ist wirklich zu Ende', async ({ page }) => {
  await ready(page)
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible()
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  const sure = page.getByRole('button', { name: 'Wirklich aufgeben' })
  await sure.waitFor()
  await tap(page, 'g1')
  await tap(page, 'f3')
  await sure.click()
  await expect(page.getByText('Du hast aufgegeben.').first()).toBeVisible()
  await page.waitForTimeout(2500)
  await page.goto('./#/spielen')
  await expect(page.getByRole('button', { name: 'Partie starten' })).toBeVisible()
  await expect(page.getByText('Angefangene Partie')).toHaveCount(0)
})

test('Ernstfall: Die Partie wird danach gleich ausgewertet', async ({ page }) => {
  test.setTimeout(120_000)
  await ready(page)
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await page.getByRole('button', { name: 'Diese Variante kann ich schon' }).click()
  await expect(page.getByText('kannst du', { exact: true }).first()).toBeVisible()
  await page.goto('./#/eroeffnungen/schottisch/ernstfall')
  for (let n = 0; n < 5; n++) {
    await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
    const c = new Chess((await fenOf(page))!)
    // Ruhige Züge ohne Gefahr, damit der Coach nicht warnt
    const all = c.moves({ verbose: true })
    const m = (n === 0 && all.find((x) => x.san === 'e4')) || all.find((x) => x.piece === 'p' && /^[ah]/.test(x.from) && !x.captured) || all[0]!
    await move(page, m.from + m.to)
    await expect(page.getByText(/denkt …|Vorsicht:/).first()).toBeVisible({ timeout: 20_000 }).catch(() => {})
    const anyway = page.getByRole('button', { name: 'Trotzdem spielen' })
    if (await anyway.count()) await anyway.click()
  }
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  await page.getByRole('link', { name: 'Partie ansehen und lernen' }).click()
  await expect(page.getByRole('row', { name: /^Genauigkeit ?geschätzt \d+ %/ })).toBeVisible({ timeout: 45_000 })
})
