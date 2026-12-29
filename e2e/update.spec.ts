import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join } from 'node:path'
import { expect, test } from '@playwright/test'
import { swReady } from './helpers'

const TYPES: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json' }

test('Neue Version: Der Hinweis kommt bei der Rückkehr zur App, ohne Neustart', async ({ page }) => {
  // Eigener kleiner Server, auf dem mitten im Test eine neue Fassung erscheint
  let extra = ''
  const server = createServer((q, r) => {
    const path = new URL(q.url!, 'http://x').pathname
    try {
      const file = readFileSync(join('dist', path === '/' ? 'index.html' : path))
      r.setHeader('Content-Type', TYPES[extname(path)] ?? (path === '/' ? 'text/html' : 'application/octet-stream'))
      r.end(path === '/sw.js' ? file.toString() + extra : file)
    } catch {
      r.statusCode = 404
      r.end()
    }
  })
  await new Promise<void>((ok) => server.listen(0, ok))
  try {
    await page.clock.install()
    await page.clock.resume()
    await page.goto(`http://localhost:${(server.address() as { port: number }).port}/#/ueben`)
    await swReady(page)
    await page.reload()
    await expect(page.getByRole('heading', { name: 'Üben' })).toBeVisible()
    await page.waitForTimeout(3000) // die Prüfung beim Start abwarten
    extra = '\n// neue Fassung'
    await expect(page.getByText('Eine neue Version ist da.')).toHaveCount(0)
    await page.clock.fastForward(60_000)
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await expect(page.getByText('Eine neue Version ist da.')).toBeVisible({ timeout: 20_000 })
    const fresh = page.waitForEvent('load')
    await page.getByRole('button', { name: 'Laden', exact: true }).click()
    await fresh
    await expect(page.getByRole('heading', { name: 'Üben' })).toBeVisible()
    await expect(page.getByText('Eine neue Version ist da.')).toHaveCount(0)
  } finally {
    server.close()
    server.closeAllConnections()
  }
})
