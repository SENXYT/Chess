import { expect, type Page } from '@playwright/test'

export async function squareXY(page: Page, sq: string) {
  const board = page.locator('.board').first()
  const box = (await board.boundingBox())!
  const black = (await board.getAttribute('data-orientation')) === 'b'
  const f = sq.charCodeAt(0) - 97
  const r = Number(sq[1]) - 1
  const s = box.width / 8
  return { x: box.x + s * ((black ? 7 - f : f) + 0.5), y: box.y + s * ((black ? r : 7 - r) + 0.5) }
}
export async function tap(page: Page, sq: string) {
  const { x, y } = await squareXY(page, sq)
  await page.mouse.click(x, y)
}
export async function move(page: Page, uci: string) {
  await tap(page, uci.slice(0, 2))
  await tap(page, uci.slice(2, 4))
  await page.waitForTimeout(80) // so schnell tippt kein Mensch; React muss die Stellung erst übernehmen
}
export async function drag(page: Page, uci: string) {
  const a = await squareXY(page, uci.slice(0, 2))
  const b = await squareXY(page, uci.slice(2, 4))
  await page.mouse.move(a.x, a.y)
  await page.mouse.down()
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 })
  await page.mouse.move(b.x, b.y, { steps: 4 })
  await page.mouse.up()
  await page.waitForTimeout(80)
}
export const fenOf = (page: Page) => page.locator('.board').first().getAttribute('data-fen')
export async function expectFen(page: Page, part: string | RegExp) {
  await expect(page.locator('.board').first()).toHaveAttribute('data-fen', part instanceof RegExp ? part : new RegExp(part.replace(/[/+]/g, '\\$&')))
}
/** Wartet, bis der Service Worker alles vorgeladen hat. */
export async function swReady(page: Page) {
  await page.evaluate(async () => {
    const reg = await navigator.serviceWorker.ready
    if (reg.active?.state !== 'activated') await new Promise((r) => reg.active!.addEventListener('statechange', r, { once: true }))
  })
}
