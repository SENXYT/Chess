import { expect, test, type Page } from '@playwright/test'
import { Chess } from '../src/lib/chess'
import { expectFen, fenOf, move, squareXY, tap } from './helpers'

const PGN = `[White "Bert"]
[Black "Morphy"]
[Result "1-0"]

1. e4 e5 2. Nf3 d6 3. d4 Bg4 4. dxe5 Bxf3 5. Qxf3 dxe5 6. Bc4 Nf6 7. Qb3 Qe7 8. Nc3 c6 9. Bg5 b5 10. Nxb5 cxb5 11. Bxb5+ Nbd7 12. O-O-O Rd8 13. Rxd7 Rxd7 14. Rd1 Qe6 15. Bxd7+ Nxd7 16. Qb8+ Nxb8 17. Rd8# 1-0`

test('Zielfeld gedrückt halten und wegziehen setzt die Figur nicht', async ({ page }) => {
  await page.goto('./#/analyse')
  const start = await fenOf(page)
  await tap(page, 'g1')
  const f3 = await squareXY(page, 'f3'), e5 = await squareXY(page, 'e5')
  await page.mouse.move(f3.x, f3.y)
  await page.mouse.down()
  await page.waitForTimeout(150)
  expect(await fenOf(page)).toBe(start) // erst beim Loslassen
  await page.mouse.move(e5.x, e5.y, { steps: 5 })
  await page.mouse.up()
  await page.waitForTimeout(150)
  expect(await fenOf(page)).toBe(start)
  // Die Figur ist noch gewählt: normal tippen geht weiter
  await tap(page, 'f3')
  await expectFen(page, '5N2/PPPPPPPP/RNBQKB1R')
})

test('Dasselbe mit dem Finger', async ({ page }, info) => {
  test.skip(info.project.name !== 'handy', 'nur mit Berührung')
  await page.goto('./#/analyse')
  const start = await fenOf(page)
  const g1 = await squareXY(page, 'g1'), f3 = await squareXY(page, 'f3'), e5 = await squareXY(page, 'e5')
  await page.touchscreen.tap(g1.x, g1.y)
  const c = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
  await touch('touchStart', f3)
  await touch('touchMove', e5)
  await touch('touchEnd')
  await page.waitForTimeout(150)
  expect(await fenOf(page)).toBe(start)
  await page.touchscreen.tap(f3.x, f3.y)
  await expectFen(page, '5N2/PPPPPPPP/RNBQKB1R')
})

test('Rochade: König weit zur Seite ziehen genügt', async ({ page }) => {
  const from = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R'
  const pull = async (king: string, files: number) => {
    const a = await squareXY(page, king)
    const size = (await squareXY(page, 'b1')).x - (await squareXY(page, 'a1')).x
    await page.mouse.move(a.x, a.y)
    await page.mouse.down()
    await page.mouse.move(a.x + files * size, a.y, { steps: 6 })
    await page.mouse.up()
    await page.waitForTimeout(80)
  }
  for (const [files, after] of [[3, 'R4RK1'], [2, 'R4RK1'], [3.45, 'R4RK1'], [-4, '2KR3R'], [-3, '2KR3R'], [-2, '2KR3R'], [1, 'R4K1R']] as const) {
    await page.goto('about:blank')
    await page.goto('./#/analyse?fen=' + encodeURIComponent(`${from} w KQkq - 0 1`))
    await pull('e1', files)
    await expectFen(page, `PPPPPPPP/${after} b`)
  }
  // Ohne Rochaderecht passiert nichts
  await page.goto('about:blank')
  await page.goto('./#/analyse?fen=' + encodeURIComponent(`${from} w Qkq - 0 1`))
  await pull('e1', 3)
  await expectFen(page, `${from} w`)
  // König und dann Turm antippen wählt nur den Turm
  await page.goto('about:blank')
  await page.goto('./#/analyse?fen=' + encodeURIComponent(`${from} w KQkq - 0 1`))
  await move(page, 'e1h1')
  await expectFen(page, `${from} w`)
})

test('Rochade mit dem Finger, auch mit Schwarz unten', async ({ page }, info) => {
  test.skip(info.project.name !== 'handy', 'nur mit Berührung')
  const from = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R'
  const c = await page.context().newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', p?: { x: number; y: number }) => c.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [p] : [] })
  for (const [turn, king, to, after] of [['w', 'e1', 'h1', 'R4RK1 b'], ['w', 'e1', 'a1', '2KR3R b'], ['b', 'e8', 'h8', ''], ['b', 'e8', 'a8', '']] as const) {
    await page.goto('about:blank')
    await page.goto(`./#/analyse?seite=${turn}&fen=` + encodeURIComponent(`${from} ${turn} KQkq - 0 1`))
    await expect(page.locator('.board').first()).toHaveAttribute('data-orientation', turn)
    const a = await squareXY(page, king), b = await squareXY(page, to)
    await touch('touchStart', a)
    for (const t of [0.3, 0.6, 1]) {
      await touch('touchMove', { x: a.x + (b.x - a.x) * t, y: a.y + 8 })
      await page.waitForTimeout(30)
    }
    await touch('touchEnd')
    if (after) await expectFen(page, after)
    else await expectFen(page, to === 'h8' ? 'r4rk1/' : '2kr3r/')
  }
})

/** Wo steht die Figur, die zuletzt auf `sq` gezogen wurde? Nimmt jedes Bild auf, bis `ms` um sind. */
async function watch(page: Page, sq: string, ms: number): Promise<boolean[]> {
  const { x, y } = await squareXY(page, sq)
  return page.evaluate(([x, y, ms]) => new Promise<boolean[]>((done) => {
    const out: boolean[] = []
    const t0 = performance.now()
    const tick = () => {
      out.push([...document.querySelectorAll('.board cg-board piece:not(.ghost)')].some((p) => {
        const r = p.getBoundingClientRect()
        return Math.hypot(r.x + r.width / 2 - x!, r.y + r.height / 2 - y!) < r.width / 4
      }))
      if (performance.now() - t0 < ms!) requestAnimationFrame(tick)
      else done(out)
    }
    tick()
  }), [x, y, ms] as const)
}

test('Figur springt nicht zurück, während der Zug geprüft wird', async ({ page }) => {
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Anna')
  await page.getByLabel('PGN-Text').fill('[White "Anna"]\n[Black "Bert"]\n[Result "0-1"]\n\n1. f3 e5 2. g4 Qh4# 0-1')
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText(/Analyse läuft/)).toHaveCount(0, { timeout: 40_000 })
  await page.getByRole('link', { name: /gegen Bert/ }).click()
  await page.getByRole('link', { name: /selbst verbessern/ }).click()
  await expect(page.getByText('Finde hier einen besseren Zug')).toBeVisible()
  await move(page, 'h2h3') // muss Stockfish erst prüfen
  await page.waitForTimeout(250)
  const seen = await watch(page, 'h3', 600)
  expect(seen.length).toBeGreaterThan(10)
  expect(seen.every(Boolean)).toBe(true)
})

test('Zugarten zählen, zum brillanten Zug springen und die Folge vorspielen', async ({ page }) => {
  test.setTimeout(90_000)
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Bert')
  await page.getByLabel('PGN-Text').fill(PGN)
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText('Analyse läuft')).toBeVisible()
  await expect(page.getByText('Analyse läuft')).toHaveCount(0, { timeout: 80_000 })
  await page.getByRole('link', { name: /gegen Morphy/ }).click()
  await page.getByRole('radio', { name: 'Zahlen' }).click()
  await page.getByRole('button', { name: /^Brillant, du/ }).click()
  await expect(page.getByText('Das war ein brillanter Zug.', { exact: true })).toBeVisible()
  const here = await fenOf(page)
  await page.getByRole('button', { name: 'Wie geht es weiter?' }).click()
  await expect(page.getByText('So geht es wahrscheinlich weiter')).toBeVisible()
  await expect.poll(() => fenOf(page), { timeout: 5000 }).not.toBe(here)
  await page.getByRole('button', { name: 'Vorführung schließen' }).click()
  expect(await fenOf(page)).toBe(here)
})

test('Falscher Zug in einer Aufgabe: Gegner antwortet auf dem Brett, danach neuer Versuch', async ({ page }) => {
  await page.goto('./#/taktik/ueben?motiv=mateIn1')
  await expect(page.getByText(/Du bist mit (Weiß|Schwarz) am Zug/)).toBeVisible()
  const start = (await fenOf(page))!
  const falsch = new Chess(start).moves({ verbose: true }).find((m) => !m.san.endsWith('#') && !m.promotion)!
  await move(page, falsch.from + falsch.to)
  await expect(page.getByText('Der Gegner antwortet:')).toBeVisible({ timeout: 20_000 })
  const reply = (await fenOf(page))!
  expect(new Chess(falsch.after).moves({ verbose: true }).map((m) => m.after)).toContain(reply)
  await page.getByRole('button', { name: 'Noch einmal versuchen' }).click()
  expect(await fenOf(page)).toBe(start)
})

test('Felder finden: Fehler zeigt das richtige Feld, am Ende zählt nur auf Anhieb', async ({ page }) => {
  await page.goto('./#/taktik/felder')
  await page.getByRole('button', { name: 'Los', exact: true }).click()
  for (let i = 1; i <= 20; i++) {
    await expect(page.getByText(`${i} / 20`)).toBeVisible()
    const sq = await page.getByRole('region', { name: 'Aufgabe' }).locator('h1 span').innerText()
    if (i === 1) {
      await tap(page, sq === 'a1' ? 'b2' : 'a1')
      await expect(page.getByText(/^Das war/)).toBeVisible()
    }
    await tap(page, sq)
  }
  await expect(page.getByText(/19 von 20 auf Anhieb/)).toBeVisible()
})

test('Antippen trifft auch dann, wenn das Brett inzwischen verrutscht ist', async ({ page }) => {
  await page.goto('./#/analyse')
  await expect(page.locator('.board').first()).toBeVisible()
  await move(page, 'e2e4')
  await page.evaluate(() => { const d = document.createElement('div'); d.style.height = '60px'; document.querySelector('.board')!.before(d) })
  await move(page, 'e7e5')
  await expectFen(page, 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR')
})
