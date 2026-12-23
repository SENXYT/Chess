import { expect, test, type Page } from '@playwright/test'
import { expectFen, fenOf, move, swReady } from './helpers'

const PGN = `[Event "Testpartie"]
[Date "2026.03.04"]
[White "Anna"]
[Black "Bert"]
[Result "1-0"]

1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`

async function ready(page: Page) {
  await page.goto('./#/start')
  await page.getByRole('button', { name: 'Ohne Aufgaben beginnen' }).click()
  await expect(page.getByText('Alles bereit')).toBeVisible()
}

test('Partie laden, analysieren, aus dem Fehler lernen', async ({ page }) => {
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Bert')
  await page.getByLabel('PGN-Text').fill(PGN)
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText('1 neue Partie geladen')).toBeVisible()
  await expect(page.getByText('1 Patzer')).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: /gegen Anna/ }).click()
  await page.getByRole('button', { name: 'Nächster Fehler' }).click()
  await expect(page.getByText('Du: Springer nach f6')).toBeVisible()
  await expect(page.getByText('Danach kann der Gegner in einem Zug mattsetzen: Dame schlägt Bauer auf f7, Matt.')).toBeVisible()
  await expect(page.getByText(/Matt/).first()).toBeVisible()
  await page.getByRole('link', { name: 'Den Fehler selbst verbessern' }).click()
  await expect(page.getByText('Finde hier einen besseren Zug')).toBeVisible()
  await move(page, 'g8f6')
  await expect(page.getByText('Das war dein Zug aus der Partie')).toBeVisible()
  // Der Gegner führt vor, warum der Zug schlecht war
  await expect(page.getByText('Dame schlägt Bauer auf f7, Matt').first()).toBeVisible({ timeout: 20_000 })
  await expectFen(page, 'r1bqkb1r/pppp1Qpp')
  await page.getByRole('button', { name: 'Noch einmal versuchen' }).click()
  await expectFen(page, 'r1bqkbnr/pppp1ppp')
  await move(page, 'g7g6')
  await expect(page.getByText('Gut: Bauer nach g6')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/Der Zug verhindert Matt/)).toBeVisible()
  // Den alten Zug vorspielen lassen: Brett zeigt die Folge
  await page.getByRole('button', { name: /Deinen Zug zeigen/ }).click()
  await expectFen(page, 'r1bqkb1r/pppp1Qpp')
  await page.getByRole('button', { name: 'Vorführung schließen' }).click()
  await page.getByRole('button', { name: 'Weiter' }).click()
  // Nicht auf Anhieb gewusst: kommt in derselben Runde noch einmal
  await expect(page.getByText('2 / 2')).toBeVisible()
  // Dieselbe Datei noch einmal: nichts doppelt
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('PGN-Text').fill(PGN)
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText('Keine neuen Partien')).toBeVisible()
})

test('Analyse anhalten und nach dem Neuladen fortsetzen', async ({ page }) => {
  const long = '1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. O-O Nf6 5. d3 d6 6. c3 O-O 7. Bg5 h6 8. Bh4 g5 9. Bg3 Bg4 10. Nbd2 Qd7 11. h3 Bh5 12. b4 Bb6 13. a4 a5 14. b5 Ne7 *'
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('PGN-Text').fill(long)
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await page.getByRole('button', { name: 'Pause' }).click()
  await expect(page.getByText('Analyse pausiert')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Analyse pausiert')).toBeVisible()
  await page.getByRole('button', { name: 'Fortsetzen' }).click()
  await expect(page.getByText(/Analyse läuft/)).toBeVisible()
  await expect(page.getByText(/Analyse läuft/)).toHaveCount(0, { timeout: 50_000 })
  await expect(page.getByRole('link', { name: /\d+ %.*Patzer/ })).toBeVisible()
})

test('Partie gegen den Computer: Coach warnt, Stand bleibt nach dem Neuladen, auch offline', async ({ page, context }) => {
  await ready(page)
  await swReady(page)
  await page.reload()
  await context.setOffline(true)
  // Feste Stellung, damit der Zufall des Computers den Test nicht ändert: Die Dame kann h7 schlagen, aber dort steht ein Turm dahinter.
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR w KQkq - 0 3'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Du bist am Zug')).toBeVisible()
  await move(page, 'h5h7')
  await expect(page.getByText('Moment, das ist gefährlich: Dame schlägt Bauer auf h7')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Der Gegner kann deine Dame auf h7 mit dem Turm schlagen.')).toBeVisible()
  await page.getByRole('button', { name: 'Anderen Zug suchen' }).click()
  await move(page, 'f1c4')
  await expect(page.getByText('Du bist am Zug')).toBeVisible({ timeout: 20_000 })
  await expectFen(page, / w .* 4$/)
  const fen = await fenOf(page)
  await page.reload()
  await page.getByRole('button', { name: 'Weiterspielen' }).click()
  await expectFen(page, fen!)
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  await expect(page.getByText('Verloren')).toBeVisible()
})

test('Endspiel: Matt in der Ecke wird gewertet, freie Stellung wird geprüft', async ({ page }) => {
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await move(page, 'a1a8')
  await expect(page.getByText('Gewonnen')).toBeVisible()
  await page.goto('./#/partien/computer?fen=quatsch')
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Diese Stellung ist nicht möglich')).toBeVisible()
  await page.goto('./#/endspiele')
  await page.getByRole('link', { name: 'Üben' }).first().click()
  await expect(page.getByText('Ziel: Gewinnen')).toBeVisible()
  await expect(page.getByText('Du bist am Zug')).toBeVisible({ timeout: 20_000 })
})

test('Partien aufräumen: auswählen, löschen, kommen beim Laden nicht zurück', async ({ page }) => {
  const game = (n: number) => `[White "Anna"]\n[Black "Gegner${n}"]\n[Date "2026.03.0${n}"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 3. Bc4 1-0`
  await page.goto('./#/partien')
  await page.getByRole('switch', { name: 'Gleich analysieren' }).click()
  await expect(page.getByRole('switch', { name: 'Gleich analysieren' })).not.toBeChecked()
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Anna')
  await page.getByLabel('PGN-Text').fill([1, 2, 3].map(game).join('\n\n'))
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText('3 neue Partien geladen')).toBeVisible()
  await page.getByRole('button', { name: 'Aufräumen' }).click()
  await page.getByRole('checkbox', { name: /Gegner2/ }).check()
  await page.getByRole('button', { name: '1 löschen' }).click()
  await expect(page.getByText('Eine Partie endgültig löschen?')).toBeVisible()
  await page.getByRole('button', { name: 'Ja, löschen' }).click()
  await expect(page.getByText('Eine Partie gelöscht')).toBeVisible()
  await expect(page.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(2)
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await expect(page.getByText('1 hattest du gelöscht, die bleiben draußen.')).toBeVisible()
  await expect(page.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(2)
  await page.getByRole('button', { name: 'Gelöschte doch laden' }).click()
  await expect(page.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(3)
  await page.getByRole('button', { name: 'Aufräumen' }).click()
  await page.getByRole('button', { name: 'Alle', exact: true }).click()
  await page.getByRole('button', { name: '3 löschen' }).click()
  await page.getByRole('button', { name: 'Ja, löschen' }).click()
  await expect(page.getByText('Noch keine Partien.')).toBeVisible()
})
