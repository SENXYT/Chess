import { expect, test, type Page } from '@playwright/test'
import { move } from './helpers'
import { openingById } from '../src/data/openings'
import { tryMove } from '../src/lib/chess'
import { openingLines } from '../src/lib/repertoire'

/** Merkt sich jede Stellung, die auf dem Brett landet, auch wenn sie nur einen Augenblick lang zu sehen ist. */
const watch = (page: Page) =>
  page.addInitScript(() => {
    const w = window as unknown as { fens: string[]; moving: number }
    w.fens = []
    w.moving = 0
    let last: Element | null = null
    let shown = '' // eigens gemerkt: `seen` leert die Liste, dieselbe Stellung soll danach nicht noch einmal zählen
    new MutationObserver(() => {
      const b = document.querySelector('.board')
      const f = b?.getAttribute('data-fen')
      if (f && f !== shown) w.fens.push((shown = f))
      // Ein neues Brett steht sofort richtig, ohne dass Figuren an ihren Platz fliegen
      if (!b || b === last) return
      last = b
      let n = 0
      // Sobald der Test selbst zieht, darf sich etwas bewegen
      b.addEventListener('mousedown', () => { n = 99 }, { capture: true, once: true })
      const look = () => {
        if (n > 5) return
        w.moving += b.querySelectorAll('piece.anim').length
        n++
        requestAnimationFrame(look)
      }
      look()
    }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['data-fen'] })
  })
const seen = (page: Page) => page.evaluate(() => (window as unknown as { fens: string[] }).fens.splice(0))
const moving = (page: Page) => page.evaluate(() => (window as unknown as { moving: number }).moving)

test('Eröffnungen abfragen: Die nächste Aufgabe zeigt vorab nicht die Lösung', async ({ page }) => {
  await watch(page)
  const steps = openingLines(openingById('schottisch')!)[0]!.steps
  const byFen = new Map(steps.filter((s) => s.mine).map((s) => [s.fenBefore, s]))
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await page.getByRole('button', { name: 'Diese Variante kann ich schon' }).click()
  await expect(page.getByText('kannst du', { exact: true }).first()).toBeVisible()
  await page.goto('./#/eroeffnungen/abfragen?eroeffnung=schottisch')
  const board = page.locator('.board').first()
  for (let n = 1; n <= 4; n++) {
    await expect(page.getByText(new RegExp(`^${n} / `))).toBeVisible()
    await expect(board).toHaveAttribute('data-fen', new RegExp(' [wb] '))
    await page.waitForTimeout(700)
    const step = byFen.get((await board.getAttribute('data-fen'))!)!
    const after = tryMove(step.fenBefore, step.san)!.after
    if (n > 1) expect(await seen(page)).not.toContain(after)
    await move(page, step.uci)
    await expect(page.getByText(/^✓?\s*Richtig: /).first()).toBeVisible()
    await seen(page)
    // Kein Knopf nötig: Die nächste Stellung kommt von allein
    await expect(page.getByRole('button', { name: 'Weiter' })).toHaveCount(0)
  }
  expect(await moving(page)).toBe(0)
})

test('Eröffnungen abfragen: Wird ein Fehler noch einmal gefragt, zieht der Gegner seinen letzten Zug noch einmal', async ({ page }) => {
  await watch(page)
  const steps = openingLines(openingById('schottisch')!)[0]!.steps
  const mine = steps.filter((s) => s.mine)
  const missed = mine[1]!
  const reply = steps[steps.indexOf(missed) - 1]!
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await page.getByRole('button', { name: 'Diese Variante kann ich schon' }).click()
  await expect(page.getByText('kannst du', { exact: true }).first()).toBeVisible()
  await page.goto('./#/eroeffnungen/abfragen?eroeffnung=schottisch')
  const board = page.locator('.board').first()
  for (const [i, s] of mine.entries()) {
    await expect(board).toHaveAttribute('data-fen', s.fenBefore)
    if (s === missed) await page.getByRole('button', { name: 'Weiß ich nicht' }).click()
    await seen(page)
    await move(page, s.uci)
    await expect(page.getByText(`${i + 2} / ${mine.length + (i ? 1 : 0)}`)).toBeVisible()
  }
  await expect(page.getByText('Noch einmal, weil es vorhin nicht geklappt hat.')).toBeVisible()
  await expect(board).toHaveAttribute('data-fen', missed.fenBefore)
  expect((await seen(page)).slice(-2)).toEqual([reply.fenBefore, reply.fenAfter])
  await expect(board.locator('.cg-shapes line')).toHaveCount(1) // roter Pfeil auf dem Zug des Gegners
})

test('Eigene Fehler: Die nächste Aufgabe zeigt vorab weder Lösung noch alte Vorführung', async ({ page }) => {
  await watch(page)
  await page.goto('./#/start')
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
  // Zwei echte Stellungen: Schäfermatt abwehren, Matt auf der Grundreihe
  const tasks = [
    { fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', played: 'Nf6', best: 'g7g6', line: ['g7g6', 'h5f3'] },
    { fen: '6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1', played: 'h3', best: 'a1a8', line: ['a1a8'] },
  ]
  await page.evaluate(async (tasks) => {
    const d = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open('schach-trainer'); q.onsuccess = () => r(q.result); q.onerror = j })
    const t = d.transaction('cards', 'readwrite')
    tasks.forEach((x, i) => t.objectStore('cards').put({
      id: `mi:t${i}:5`, kind: 'mistake', due: Date.now() - 1000, lastDay: '', createdAt: Date.now(),
      fsrs: { due: new Date(), stability: 0, difficulty: 0, elapsed_days: 0, scheduled_days: 0, reps: 0, lapses: 0, state: 0, learning_steps: 0 },
      mistake: { gameId: `t${i}`, ply: 5, fen: x.fen, played: x.played, best: x.best, bestLine: x.line, accepted: [x.best], explanation: [], motifs: [], label: 'Test', drop: [50, 0] },
    }))
    await new Promise((r) => { t.oncomplete = r })
  }, tasks)
  await page.goto('./#/ueben/fehler')
  await page.getByRole('link', { name: '2 Stellungen üben' }).click()
  await expect(page.getByText('1 / 2')).toBeVisible()
  const now = (await page.locator('.board').first().getAttribute('data-fen'))!
  const first = tasks.find((t) => t.fen === now)!
  const second = tasks.find((t) => t.fen !== now)!
  await move(page, first.best)
  await page.getByRole('button', { name: '▶ Besseren Zug zeigen' }).click()
  await seen(page)
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(page.getByText('2 / 2')).toBeVisible()
  await page.waitForTimeout(300)
  expect(await seen(page)).toEqual([second.fen])
  expect(await moving(page)).toBe(0)
})

test('Das Menü steht auf allen Seiten an derselben Stelle', async ({ page }, info) => {
  if (info.project.name === 'desktop') await page.setViewportSize({ width: 1180, height: 820 }) // iPad quer
  await page.goto('./#/start')
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
  await page.goto('./#/')
  const menu = page.getByRole('navigation', { name: 'Hauptmenü' })
  const names = ['Heute', 'Üben', 'Spielen', 'Ich']
  const places = () => Promise.all(names.map((name) => menu.getByRole('link', { name, exact: true }).boundingBox()))
  const first = await places()
  for (const name of [...names.slice(1), 'Heute']) {
    await menu.getByRole('link', { name, exact: true }).click()
    await expect(menu.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page')
    expect(await places()).toEqual(first)
  }
})

test('iPad: Der Text unter dem Brett verschwindet nicht hinter den Knöpfen, das Bild auf Heute ist nicht angeschnitten', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop')
  await page.setViewportSize({ width: 820, height: 1106 }) // hochkant, mit der Leiste von Safari
  await page.goto('./#/start')
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
  await page.goto('./#/spielen')
  await page.getByRole('radio', { name: 'Weiß' }).click()
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await move(page, 'e2e4')
  const talk = page.getByText(/^Ich: /)
  await expect(talk).toBeVisible({ timeout: 20_000 })
  const text = (await talk.boundingBox())!, tip = (await page.getByRole('button', { name: 'Tipp', exact: true }).boundingBox())!
  expect(text.y + text.height).toBeLessThan(tip.y)

  await page.setViewportSize({ width: 1180, height: 820 }) // quer
  await page.goto('./#/')
  const picture = page.locator('.crop:visible').first()
  await expect(picture).toBeVisible()
  await expect.poll(async () => {
    const pic = (await picture.boundingBox())!, box = (await picture.locator('..').boundingBox())!
    return pic.width <= box.width + 1 && pic.height >= box.height - 1
  }).toBe(true)
})
