import { expect, test, type Browser, type Page, type TestInfo } from '@playwright/test'
import { swReady } from '../e2e/helpers'

const PW = 'geheim-1234'
const mail = (info: TestInfo) => `t${Date.now()}-${info.workerIndex}-${Math.random().toString(36).slice(2, 7)}@example.com`

async function device(browser: Browser, info: TestInfo): Promise<Page> {
  const { viewport, isMobile, hasTouch, userAgent, locale, baseURL } = info.project.use
  const c = await browser.newContext({ viewport, isMobile, hasTouch, userAgent, locale, baseURL })
  const p = await c.newPage()
  p.on('pageerror', (e) => { throw e })
  return p
}
async function begin(p: Page) {
  await p.goto('./#/start')
  await p.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await p.getByRole('button', { name: 'Zum heutigen Training' }).click()
  await expect(p.getByRole('button', { name: 'Training starten' })).toBeVisible()
}
async function enter(p: Page, email: string, neu: boolean, pw = PW) {
  await p.getByRole('radio', { name: neu ? 'Neues Konto' : 'Anmelden' }).click()
  await p.getByLabel('E-Mail').fill(email)
  await p.getByLabel('Passwort').fill(pw)
  await p.getByRole('button', { name: neu ? 'Konto anlegen' : 'Anmelden', exact: true }).click()
}
const today = (p: Page) => expect(p.getByRole('heading', { name: 'Heute' })).toBeVisible({ timeout: 20_000 })
async function saved(p: Page) {
  await p.goto('./#/konto')
  await expect(p.getByText('Gespeichert', { exact: true })).toBeVisible({ timeout: 20_000 })
}
async function addGame(p: Page, white: string) {
  await p.goto('./#/partien')
  await p.getByRole('radio', { name: 'PGN' }).click()
  await p.getByLabel('Dein Name in der Partie').fill(white)
  await p.getByLabel('PGN-Text').fill(`[White "${white}"]\n[Black "Gegner"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`)
  await p.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(p.getByText('Analyse läuft')).toBeVisible()
  await expect(p.getByText('Analyse läuft')).toHaveCount(0, { timeout: 40_000 })
}

test('Konto anlegen, zweites Gerät hat denselben Stand, Änderungen kommen von selbst an', async ({ browser }, info) => {
  const email = mail(info)
  const a = await device(browser, info)
  await begin(a)
  await addGame(a, 'Anna')
  await a.goto('./#/konto')
  await enter(a, email, true)
  await today(a)
  await saved(a)

  const b = await device(browser, info)
  await b.goto('./')
  await b.getByRole('link', { name: 'Ich habe schon ein Konto' }).click()
  await enter(b, email, false)
  await today(b) // keine Einstufung mehr nötig
  await b.goto('./#/partien')
  await b.getByRole('link', { name: /gegen Gegner/ }).click()
  await expect(b.getByRole('row', { name: /^Genauigkeit.* \d+ %/ })).toBeVisible() // Analyse kam mit

  // Auf Gerät B etwas ändern, ohne auf „Abgleichen“ zu drücken
  await b.goto('./#/einstellungen')
  await b.getByRole('radio', { name: '40 Min.' }).click()
  await b.waitForTimeout(6500)
  await a.goto('./#/konto')
  await a.reload()
  await saved(a)
  await a.goto('./#/einstellungen')
  await expect(a.getByRole('radio', { name: '40 Min.' })).toBeChecked()
})

test('Offline üben, danach wird gespeichert; Abmelden warnt vor Verlust', async ({ browser }, info) => {
  const email = mail(info)
  const a = await device(browser, info)
  await begin(a)
  await a.goto('./#/konto')
  await enter(a, email, true)
  await today(a)
  await saved(a)
  await swReady(a) // erst danach geht die App ohne Internet
  await a.reload()
  await saved(a)
  await a.context().setOffline(true)
  await a.goto('./#/einstellungen')
  await a.getByRole('radio', { name: '60 Min.' }).click()
  await a.goto('./#/konto')
  await a.getByRole('button', { name: 'Abmelden' }).click()
  await expect(a.getByText('Es ist noch nicht alles gespeichert')).toBeVisible()
  await a.getByRole('button', { name: 'Angemeldet bleiben' }).click()
  await a.context().setOffline(false)
  await saved(a)
  await a.getByRole('button', { name: 'Abmelden' }).click()
  await expect(a.getByRole('radio', { name: 'Neues Konto' })).toBeVisible()
  await a.goto('./#/')
  await expect(a.getByText('Willkommen beim Schach-Trainer')).toBeVisible() // Gerät ist leer
  await a.getByRole('link', { name: 'Ich habe schon ein Konto' }).click()
  await enter(a, email, false)
  await today(a)
  await a.goto('./#/einstellungen')
  await expect(a.getByRole('radio', { name: '60 Min.' })).toBeChecked()
})

test('Gerät mit eigenem Stand: zusammenführen behält beide Partien, Löschen gilt überall', async ({ browser }, info) => {
  const email = mail(info)
  const [a, b] = [await device(browser, info), await device(browser, info)]
  await Promise.all([begin(a).then(() => addGame(a, 'Anna')), begin(b).then(() => addGame(b, 'Bert'))])
  await a.goto('./#/konto')
  await enter(a, email, true)
  await today(a)
  await saved(a)
  await b.goto('./#/konto')
  await enter(b, email, false)
  await b.getByRole('button', { name: 'Beides zusammenführen' }).click()
  await today(b)
  await b.goto('./#/partien')
  await expect(b.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(2)
  await saved(b)

  // Löschen gilt auf beiden Geräten
  await b.goto('./#/partien')
  await b.getByRole('button', { name: 'Aufräumen' }).click()
  await b.getByRole('checkbox', { name: /gegen Gegner/ }).first().check()
  await b.getByRole('button', { name: '1 löschen' }).click()
  await b.getByRole('button', { name: 'Ja, löschen' }).click()
  await expect(b.getByText('Eine Partie gelöscht')).toBeVisible()
  await b.waitForTimeout(6500)
  await saved(b)
  await a.goto('./#/konto')
  await a.reload()
  await saved(a)
  await a.goto('./#/partien')
  await expect(a.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(1)
})

test('Fehler werden erklärt, Konto löschen entfernt die Daten im Internet, nicht hier', async ({ browser }, info) => {
  const email = mail(info)
  const a = await device(browser, info)
  await begin(a)
  await a.goto('./#/konto')
  await enter(a, email, true, 'kurz')
  await expect(a.getByText('Das Passwort ist zu kurz')).toBeVisible()
  await enter(a, email, true)
  await today(a)
  await saved(a)
  const b = await device(browser, info)
  await b.goto('./#/konto')
  await enter(b, email, true)
  await expect(b.getByText('Für diese E-Mail gibt es schon ein Konto. Melde dich an.')).toBeVisible()
  await enter(b, email, false, 'falsch-falsch')
  await expect(b.getByText('E-Mail oder Passwort stimmt nicht.')).toBeVisible()
  await b.getByRole('button', { name: 'Passwort vergessen' }).click()
  await expect(b.getByText('E-Mail ist unterwegs')).toBeVisible()

  await a.getByRole('button', { name: 'Konto löschen' }).click()
  await a.getByLabel('Dein Passwort zur Bestätigung').fill(PW)
  await a.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(a.getByRole('radio', { name: 'Neues Konto' })).toBeVisible()
  await a.goto('./#/')
  await today(a)
  await enter(b, email, false)
  await expect(b.getByText('E-Mail oder Passwort stimmt nicht.')).toBeVisible()
})

test('Konto löschen gilt auch, wenn ein zweites Gerät noch offen ist', async ({ browser, request }, info) => {
  const email = mail(info)
  const [a, b] = [await device(browser, info), await device(browser, info)]
  await begin(a)
  await a.goto('./#/konto')
  await enter(a, email, true)
  await today(a)
  await saved(a)
  await b.goto('./#/konto')
  await enter(b, email, false)
  await today(b)
  await saved(b)
  const uid = await b.evaluate(() => new Promise<string>((ok) => {
    const r = indexedDB.open('schach-trainer')
    r.onsuccess = () => { const q = r.result.transaction('sync').objectStore('sync').get('#konto'); q.onsuccess = () => { ok(q.result.uid); r.result.close() } }
  }))
  const inCloud = async () => {
    const at = `http://127.0.0.1:8085/v1/projects/demo-schach/databases/(default)/documents/konten/${uid}`
    const headers = { Authorization: 'Bearer owner' }
    const list = (await (await request.get(`${at}/daten`, { headers })).json()) as { documents?: unknown[] }
    return [(await request.get(at, { headers })).status(), list.documents?.length ?? 0]
  }
  expect((await inCloud())[0]).toBe(200)
  expect((await inCloud())[1]).toBeGreaterThan(0)
  await a.getByRole('button', { name: 'Konto löschen' }).click()
  await a.getByLabel('Dein Passwort zur Bestätigung').fill(PW)
  await a.getByRole('button', { name: 'Endgültig löschen' }).click()
  await expect(a.getByRole('radio', { name: 'Neues Konto' })).toBeVisible()
  expect(await inCloud()).toEqual([404, 0])
  // Das zweite Gerät meldet sich wieder beim Konto
  await b.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(b.getByText('Dein Konto wurde gelöscht')).toBeVisible({ timeout: 25_000 })
  expect(await inCloud()).toEqual([404, 0])
  await b.goto('./#/')
  await expect(b.getByRole('button', { name: 'Training starten' })).toBeVisible()
  await expect(a.getByText('Dein Konto wurde gelöscht')).toHaveCount(0)
})

test('Regeln: Fremde und nicht Angemeldete kommen nicht an die Daten', async ({ request }, info) => {
  const AUTH = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo'
  const DB = 'http://127.0.0.1:8085/v1/projects/demo-schach/databases/(default)/documents'
  const join = async () => (await (await request.post(AUTH, { data: { email: mail(info), password: PW, returnSecureToken: true } })).json()) as { idToken: string; localId: string }
  const [x, y] = [await join(), await join()]
  const as = (t?: string) => (t ? { Authorization: `Bearer ${t}` } : undefined)
  const head = `${DB}/konten/${x.localId}`, item = `${head}/daten/kv%3Aa`
  const good = { fields: { rev: { integerValue: '1' }, d: { stringValue: '{}' } } }
  expect((await request.patch(item, { data: good, headers: as(x.idToken) })).status()).toBe(200)
  expect((await request.get(item, { headers: as(x.idToken) })).status()).toBe(200)
  for (const h of [as(y.idToken), as()]) {
    expect((await request.get(item, { headers: h })).status()).toBe(403)
    expect((await request.get(`${head}/daten`, { headers: h })).status()).toBe(403)
    expect((await request.patch(item, { data: good, headers: h })).status()).toBe(403)
    expect((await request.patch(head, { data: { fields: { rev: { integerValue: '9' } } }, headers: h })).status()).toBe(403)
    expect((await request.delete(item, { headers: h })).status()).toBe(403)
  }
  expect((await request.patch(item, { data: { fields: { rev: { integerValue: '1' }, d: { integerValue: '5' } } }, headers: as(x.idToken) })).status()).toBe(403)
  expect((await request.patch(`${DB}/anderes/x`, { data: good, headers: as(x.idToken) })).status()).toBe(403)
})
