import { expect, test, type Page } from '@playwright/test'
import { Chess } from '../src/lib/chess'
import { moveWords } from '../src/lib/words'
import { drag, expectFen, fenOf, move, swReady, tap } from './helpers'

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
  // Übersicht zuerst: Zugarten und Genauigkeit beider Seiten. Für eine Elo-Schätzung ist die Partie zu kurz.
  await expect(page.getByText(/Gekippt ist die Partie in Zug 3: Springer nach f6/)).toBeVisible()
  await expect(page.getByRole('row', { name: /^Gespielt wie Elo – –$/ })).toBeVisible()
  await expect(page.getByRole('row', { name: /^Genauigkeit ?geschätzt \d+ % \d+ %$/ })).toBeVisible()
  await page.getByRole('button', { name: /Patzer, du: 1/ }).click()
  await expectFen(page, 'r1bqkb1r/pppp1ppp/2n2n2')
  await expect(page.getByText('Du: Springer nach f6')).toBeVisible()
  await expect(page.getByText('Danach kann der Gegner in einem Zug mattsetzen: Dame schlägt Bauer auf f7, Matt.')).toBeVisible()
  await expect(page.getByRole('button', { name: '▶ Warum?' })).toBeVisible()
  await page.goBack()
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
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible()
  await move(page, 'h5h7')
  await expect(page.getByText('Vorsicht: Dame schlägt Bauer auf h7')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Danach kann ich deine Dame auf h7 mit dem Turm schlagen.')).toBeVisible()
  await page.getByRole('button', { name: 'Anderen Zug suchen' }).click()
  await move(page, 'f1c4')
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expectFen(page, / w .* 4$/)
  const fen = await fenOf(page)
  await page.reload()
  await page.getByRole('button', { name: 'Weiterspielen' }).click()
  await expectFen(page, fen!)
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Du hast aufgegeben.' })).toContainText('Verloren')
})

test('Endspiel: Matt in der Ecke wird gewertet, freie Stellung wird geprüft', async ({ page }) => {
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await move(page, 'a1a8')
  await expect(page.getByRole('status').filter({ hasText: 'Gewonnen' })).toBeVisible()
  await page.goto('./#/partien/computer?fen=quatsch')
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Diese Stellung ist nicht möglich')).toBeVisible()
  await page.goto('./#/endspiele')
  await page.getByRole('main').getByRole('link', { name: 'Üben', exact: true }).first().click()
  await expect(page.getByText('Ziel: Gewinnen')).toBeVisible()
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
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
  await expect(page.getByText('Eine hattest du gelöscht, sie bleibt draußen.')).toBeVisible()
  await expect(page.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(2)
  await page.getByRole('button', { name: 'Gelöschte doch laden' }).click()
  await expect(page.getByRole('link', { name: /gegen Gegner/ })).toHaveCount(3)
  await page.getByRole('button', { name: 'Aufräumen' }).click()
  await page.getByRole('button', { name: 'Alle', exact: true }).click()
  await page.getByRole('button', { name: '3 löschen' }).click()
  await page.getByRole('button', { name: 'Ja, löschen' }).click()
  await expect(page.getByText('Noch keine Partien.')).toBeVisible()
})

test('Eigene Fehler: Anzahl selbst wählen, Gruppen löschen', async ({ page }) => {
  await ready(page)
  // 30 echte Übungen derselben Art anlegen: halb kleine Fehler, halb Patzer
  await page.evaluate(async () => {
    const d = await new Promise<IDBDatabase>((r, j) => { const q = indexedDB.open('schach-trainer'); q.onsuccess = () => r(q.result); q.onerror = j })
    const t = d.transaction('cards', 'readwrite')
    for (let i = 0; i < 30; i++)
      t.objectStore('cards').put({
        id: `mi:t${i}:5`, kind: 'mistake', due: Date.now() - 1000, lastDay: '', createdAt: Date.now(),
        fsrs: { due: new Date(), stability: 0, difficulty: 0, elapsed_days: 0, scheduled_days: 0, reps: 0, lapses: 0, state: 0, learning_steps: 0 },
        mistake: { gameId: `t${i}`, ply: 5, fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', played: 'Nf6', best: 'g7g6', bestLine: ['g7g6'], accepted: ['g7g6'], explanation: [], motifs: [], label: 'Test', drop: [50, i % 2 ? 40 : 0] },
      })
    await new Promise((r) => { t.oncomplete = r })
  })
  await page.goto('./#/ueben/fehler')
  await page.getByRole('radio', { name: '5', exact: true }).click()
  await page.getByRole('link', { name: '5 Stellungen üben' }).click()
  await expect(page.getByText('1 / 5')).toBeVisible()
  await page.goto('./#/ueben/fehler')
  await page.getByRole('radio', { name: 'Alle 30' }).click()
  await expect(page.getByRole('link', { name: '30 Stellungen üben' })).toBeVisible()
  await page.getByRole('button', { name: 'Übungen löschen' }).click()
  await page.getByRole('button', { name: 'Nur kleine Fehler (15)' }).click()
  await page.getByRole('button', { name: 'Löschen', exact: true }).click()
  await expect(page.getByRole('link', { name: '15 Stellungen üben' })).toBeVisible()
})

test('Coach wählen, wechseln und abschalten', async ({ page }) => {
  await ready(page)
  await page.goto('./#/')
  await expect(page.getByText('Wer soll dich trainieren?')).toBeVisible()
  await page.getByRole('radio', { name: /Sherlock/ }).click()
  await expect(page.getByText('Wer soll dich trainieren?')).toHaveCount(0)
  await expect(page.getByRole('img', { name: 'Sherlock Holmes, dein Coach' })).toBeVisible()
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await move(page, 'a1a8')
  await expect(page.getByRole('status').filter({ hasText: 'Gewonnen' }).getByRole('img', { name: 'Sherlock Holmes, dein Coach' })).toBeVisible()
  await page.goto('./#/einstellungen')
  await page.getByRole('radio', { name: 'Ohne Coach' }).click()
  await page.goto('./#/')
  await expect(page.getByRole('button', { name: 'Training starten' })).toBeVisible()
  await expect(page.getByRole('img', { name: /dein Coach/ })).toHaveCount(0)
})

test('Der Coach geht die Partie durch wie bei einer Trainerstunde: erklären, selbst verbessern, zeigen, Abschluss', async ({ page }) => {
  test.setTimeout(90_000)
  await ready(page)
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Bert')
  await page.getByLabel('PGN-Text').fill('[White "Anna"]\n[Black "Bert"]\n[Result "1-0"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await page.getByRole('link', { name: /gegen Anna/ }).click()
  await page.getByRole('link', { name: 'Mit Merlin durchgehen' }).click({ timeout: 60_000 })
  // Es geht mit dem ersten Zug los, „Weiter“ ist immer genau ein Zug und bleibt an derselben Stelle
  await expect(page.getByText('Gegner: Bauer nach e4')).toBeVisible({ timeout: 10_000 })
  const weiter = page.getByRole('button', { name: 'Weiter', exact: true })
  const place = (await weiter.boundingBox())!.y
  for (const words of ['Du: Bauer nach e5', 'Gegner: Läufer nach c4', 'Du: Springer nach c6', 'Gegner: Dame nach h5']) {
    await weiter.click()
    await expect(page.getByText(words)).toBeVisible()
    expect(Math.abs((await weiter.boundingBox())!.y - place)).toBeLessThan(1)
  }
  // Zurück zum Anfang und direkt zum nächsten wichtigen Moment springen: Grund nennen, besseren Zug nicht verraten
  for (let i = 0; i < 5; i++) await page.getByRole('button', { name: 'Zug zurück' }).click()
  await expect(page.getByText('Das ist der Anfang der Partie.')).toBeVisible()
  await page.getByRole('button', { name: 'Wichtiger Moment' }).click()
  await expect(page.getByText('Gegner: Dame nach h5')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Wichtiger Moment' }).click()
  await expect(page.getByText('Das war ein schwerer Fehler.')).toBeVisible({ timeout: 10_000 })
  await expect(page.getByRole('img', { name: 'Bewertung: Weiß kann im nächsten Zug mattsetzen' })).toBeVisible()
  await expect(page.getByText('Du: Springer nach f6')).toBeVisible()
  await expect(page.getByText('Danach kann der Gegner in einem Zug mattsetzen', { exact: false })).toBeVisible()
  await expect(page.getByText(/Bauer nach g6/)).toHaveCount(0)
  // Einzelne Züge: auch gute Züge und die des Gegners bekommen einen Kommentar
  await page.getByRole('button', { name: 'Zug zurück' }).click()
  await expect(page.getByText('Gegner: Dame nach h5')).toBeVisible()
  await weiter.click()
  await page.getByRole('button', { name: '↻ Noch einmal' }).click()
  await expect(page.getByText('Zug 3: Finde einen besseren Zug.')).toBeVisible()
  await expectFen(page, 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b')
  await move(page, 'g8f6')
  await expect(page.getByText('Das war dein Zug aus der Partie')).toBeVisible()
  await page.getByRole('button', { name: 'Noch einmal versuchen' }).click()
  await move(page, 'g7g6')
  await expect(page.getByText('Gut: Bauer nach g6')).toBeVisible()
  await weiter.click()
  await expect(page.getByText('Gegner: Dame schlägt Bauer auf f7, Matt')).toBeVisible()
  await page.getByRole('button', { name: 'Zum Abschluss' }).click()
  await expect(page.getByText('mit deinen besseren Zügen', { exact: true })).toBeVisible({ timeout: 10_000 })
  await expect(page.getByText('Das nimmst du mit: Matt in 1')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Genau das üben' })).toBeVisible()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByRole('row', { name: /^Genauigkeit/ })).toBeVisible()
  // Noch einmal, diesmal den besten Zug zeigen lassen
  await page.getByRole('link', { name: 'Mit Merlin durchgehen' }).click()
  await page.getByRole('button', { name: 'Wichtiger Moment' }).click()
  await expect(page.getByText('Gegner: Dame nach h5')).toBeVisible({ timeout: 10_000 })
  await page.getByRole('button', { name: 'Wichtiger Moment' }).click()
  await page.getByRole('button', { name: '★ Bester Zug' }).click({ timeout: 10_000 })
  await expect(page.getByText('Besser: Bauer nach g6')).toBeVisible()
})

test('Beim Spielen zurückblättern: nur anschauen, die Partie bleibt stehen', async ({ page }) => {
  await ready(page)
  const start = '4k3/8/8/8/8/8/4P3/R3K2R w KQ - 0 1'
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent(start))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Los geht es. Du fängst an.')).toBeVisible()
  await move(page, 'a1a7')
  await expect(page.getByRole('group', { name: 'Zugliste' }).getByRole('button')).toHaveCount(2, { timeout: 20_000 })
  const now = (await page.locator('.board').first().getAttribute('data-fen'))!
  await page.getByRole('button', { name: 'Zug zurück' }).click()
  await expectFen(page, '4k3/R7/8/8/8/8/4P3/4K2R b')
  await expect(page.getByText('Du: Turm nach a7').first()).toBeVisible()
  await page.getByRole('button', { name: 'Zug zurück' }).click()
  await expectFen(page, start)
  await move(page, 'h1h8') // beim Zurückschauen zieht man nicht
  await expectFen(page, start)
  await page.getByRole('button', { name: 'Zurück zur Partie' }).click()
  await expectFen(page, now)
  // Mit dem Pfeil bis zum Ende geht es auch zurück in die Partie
  await page.getByRole('button', { name: 'Zug zurück' }).click()
  await page.getByRole('button', { name: 'Zug vor', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Rückgängig' })).toBeEnabled()
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expectFen(page, start)
})

test('Züge vorziehen: werden sofort gespielt, verfallen, wenn sie nicht gehen, und lassen sich zurücknehmen', async ({ page }) => {
  await ready(page)
  // Schwarz hat nach dem Turmzug nur ein Feld: König nach g8
  const begin = async () => {
    await page.goto('about:blank')
    await page.goto('./#/partien/computer?fen=' + encodeURIComponent('7k/8/6K1/8/8/8/8/R7 w - - 0 1'))
    const drop = page.getByRole('button', { name: 'Verwerfen' })
    if (await drop.isVisible().catch(() => false)) await drop.click()
    await page.getByRole('button', { name: 'Partie starten' }).click()
    await expect(page.getByText('Los geht es. Du fängst an.')).toBeVisible()
    await move(page, 'a1b1')
  }
  await begin()
  await move(page, 'b1b8')
  await expect(page.getByRole('button', { name: /1 Zug vorgezogen/ })).toBeVisible()
  await expectFen(page, '1R5k/8/6K1/8/8/8/8/8 b') // so sieht es schon aus
  await expect(page.getByRole('status').filter({ hasText: 'Schachmatt' })).toContainText('Gewonnen', { timeout: 20_000 })
  await expectFen(page, '1R4k1/8/6K1/8/8/8/8/8 b')
  // Zwei hintereinander, einer davon gezogen
  await begin()
  await move(page, 'b1c1')
  await drag(page, 'c1c8')
  await expect(page.getByRole('button', { name: /2 Züge vorgezogen/ })).toBeVisible()
  await expect.poll(() => fenOf(page), { timeout: 20_000 }).toMatch(/^2R\S+ w|^2R\S+ b \S+ \S+ \S+ 3/)
  await page.getByRole('button', { name: 'Aufgeben' }).click({ timeout: 3000 }).then(() => page.getByRole('button', { name: 'Wirklich aufgeben' }).click()).catch(() => {}) // außer es ist schon matt
  // Zwei hintereinander, beide angetippt: Der zweite löscht den ersten nicht
  await begin()
  await move(page, 'b1c1')
  await page.waitForTimeout(60)
  await move(page, 'c1c8')
  await expect(page.getByRole('button', { name: /2 Züge vorgezogen/ })).toBeVisible()
  await page.getByRole('button', { name: 'Aufgeben' }).click({ timeout: 3000 }).then(() => page.getByRole('button', { name: 'Wirklich aufgeben' }).click()).catch(() => {}) // außer es ist schon matt
  // Geht nicht: König neben König
  await begin()
  await move(page, 'g6h7')
  await expect(page.getByRole('button', { name: /1 Zug vorgezogen/ })).toBeVisible()
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expectFen(page, '6k1/8/6K1/8/8/8/8/1R6 w')
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  // Zurücknehmen durch Tippen auf ein leeres Feld
  await begin()
  await move(page, 'b1b8')
  await tap(page, 'd4')
  await expect(page.getByRole('button', { name: /vorgezogen/ })).toHaveCount(0)
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
  await expectFen(page, '6k1/8/6K1/8/8/8/8/1R6 w')
})

test('Quadratregel: Das Quadrat steht auf dem Brett, Tipp und Rückgängig helfen, wer aufgibt, sieht die Schritte', async ({ page }) => {
  await ready(page)
  await page.goto('./#/endspiele/quadratregel/2')
  await expect(page.locator('square.mark-zone')).toHaveCount(25)
  await expect(page.getByText(/Dein König steht in den grünen Feldern/)).toBeVisible()
  await page.getByRole('button', { name: 'Tipp', exact: true }).click()
  await page.getByRole('button', { name: 'Zug zeigen' }).click({ timeout: 20_000 })
  await expect(page.getByText('Das ist mein Vorschlag.')).toBeVisible()
  await move(page, 'c5b4') // weg vom Bauern
  await expect(page.getByText('Du bist am Zug', { exact: true })).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Rückgängig' }).click()
  await expectFen(page, '8/8/8/2k5/6P1/8/8/K7 b')
  await page.getByRole('button', { name: 'Aufgeben' }).click()
  await page.getByRole('button', { name: 'Wirklich aufgeben' }).click()
  await expect(page.getByText('Noch nicht geschafft. So geht es:')).toBeVisible()
  await expect(page.getByText(/wird das Quadrat kleiner/)).toBeVisible()
})

test('Patt in gewonnener Stellung: Der Coach warnt vorher und lobt danach nicht den alten Zug', async ({ page }) => {
  await ready(page)
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('7k/8/8/6Q1/8/8/8/K7 w - - 0 1'))
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Los geht es. Du fängst an.')).toBeVisible()
  await move(page, 'g5g6')
  await expect(page.getByText(/Das heißt Patt/)).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText('Los geht es. Du fängst an.')).toBeHidden()
  await page.getByRole('button', { name: 'Anderen Zug suchen' }).click()
  await expect(page.getByText(/Das heißt Patt/)).toHaveCount(0)
  await expectFen(page, '7k/8/8/6Q1/8/8/8/K7 w')
  await move(page, 'g5g6')
  await page.getByRole('button', { name: 'Trotzdem spielen' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Patt.' })).toContainText('Unentschieden', { timeout: 20_000 })
})

test('Gegen den Coach spielen: Er kommentiert Züge, warnt vor Drohungen, und man kann ihn antippen und wechseln', async ({ page }) => {
  test.setTimeout(60_000)
  await ready(page)
  await page.goto('./#/partien/computer?fen=' + encodeURIComponent('4k3/8/8/8/8/8/4P3/R3K2R w KQ - 0 1'))
  await expect(page.getByRole('radio', { name: 'Merlin', exact: true })).toBeChecked()
  await page.getByRole('button', { name: 'Partie starten' }).click()
  await expect(page.getByText('Los geht es. Du fängst an.')).toBeVisible()
  await expect(page.getByRole('img', { name: /Bewertung|besser|Matt/ }).first()).toBeVisible()
  await move(page, 'a1a7')
  await expect(page.getByText('Du: Turm nach a7')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByText(/^Ich: König nach/)).toBeVisible({ timeout: 20_000 })
  await page.getByRole('button', { name: 'Tipp', exact: true }).click()
  await expect(page.getByText('Diese Figur kann etwas Gutes. Findest du den Zug selbst?')).toBeVisible()
  // Hilfen ausschalten wirkt sofort
  await page.getByRole('button', { name: 'Hilfen einstellen' }).click()
  await page.getByRole('switch', { name: /Rückmeldung zu jedem Zug/ }).click()
  await page.getByRole('button', { name: 'Hilfen einstellen' }).click()
  await page.getByRole('button', { name: /dein Coach\. Coach wechseln/ }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Coach wechseln' })
  await dialog.getByRole('radio', { name: /Thor/ }).click()
  await dialog.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByText(/^Thor: /)).toBeVisible()
})

test('Der Coach spricht von selbst, auch im täglichen Training, und lässt sich auf Tippen umstellen', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { gespielt: number[] }
    w.gespielt = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) w.gespielt.push(this.buffer.duration); return start.apply(this, a) }
  })
  const played = () => page.evaluate(() => (window as unknown as { gespielt: number[] }).gespielt.filter((d) => d > 0.6).length)
  await ready(page)
  await page.goto('./#/')
  await page.getByRole('radio', { name: /Sherlock/ }).click()
  await expect.poll(played, { timeout: 15_000 }).toBeGreaterThan(0)
  // Falscher Zug beim Lernen: Der Coach sagt etwas, ohne dass man den Lautsprecher antippt
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await expect(page.getByText('Spiele: Bauer nach e4')).toBeVisible()
  await page.waitForTimeout(400)
  const wrong = async (uci: string) => { const n = await played(); await move(page, uci); await expect(page.getByRole('button', { name: 'Anhören' })).toBeVisible(); return n }
  let n = await wrong('a2a3')
  await expect.poll(played, { timeout: 15_000 }).toBeGreaterThan(n)
  await page.goto('./#/einstellungen')
  await page.getByRole('radio', { name: 'Erst auf Tippen' }).click()
  await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
  await expect(page.getByText('Spiele: Bauer nach e4')).toBeVisible()
  await page.waitForTimeout(400)
  n = await wrong('h2h3')
  await page.waitForTimeout(1500)
  expect(await played()).toBe(n)
  await page.getByRole('button', { name: 'Anhören' }).click()
  await expect.poll(played, { timeout: 15_000 }).toBeGreaterThan(n)
})

test('Stimme und Töne lassen sich ganz ausschalten', async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { stimme: number; toene: number }
    w.stimme = 0
    w.toene = 0
    const voice = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer && this.buffer.duration > 0.6) w.stimme++; return voice.apply(this, a) }
    const beep = OscillatorNode.prototype.start
    OscillatorNode.prototype.start = function (...a) { w.toene++; return beep.apply(this, a) }
  })
  const heard = () => page.evaluate(() => { const w = window as unknown as { stimme: number; toene: number }; return [w.stimme, w.toene] })
  const wrong = async (uci: string) => {
    await page.goto('./#/')
    await page.goto('./#/eroeffnungen/schottisch/lernen/sco-1')
    await expect(page.getByText('Spiele: Bauer nach e4')).toBeVisible()
    await page.waitForTimeout(400)
    await move(page, uci)
    await expect(page.getByRole('button', { name: /dein Coach/ }).first()).toBeVisible()
  }
  await ready(page)
  // Erst die Gegenprobe: Mit Ton hört man beides
  await wrong('a2a3')
  await expect.poll(async () => (await heard()).every((n) => n > 0), { timeout: 15_000 }).toBe(true)
  await page.getByRole('button', { name: /dein Coach/ }).first().click()
  await page.getByRole('radio', { name: 'Aus', exact: true }).click()
  await page.getByRole('switch', { name: 'Töne beim Ziehen' }).click()
  await expect(page.getByRole('switch', { name: 'Töne beim Ziehen' })).not.toBeChecked()
  await page.getByRole('radio', { name: /Sherlock/ }).click() // stellt sich sonst vor
  await page.getByRole('button', { name: 'Fertig' }).click()
  await page.reload()
  const before = await heard()
  await wrong('h2h3')
  await page.waitForTimeout(1500)
  expect(await heard()).toEqual(before)
  await expect(page.getByRole('button', { name: 'Anhören' })).toHaveCount(0)
  // In den Einstellungen geht es wieder an
  await page.goto('./#/einstellungen')
  await expect(page.getByRole('radio', { name: 'Aus', exact: true })).toBeChecked()
  await page.getByRole('radio', { name: 'Sofort' }).click()
  await wrong('a2a3')
  await expect.poll(async () => (await heard())[0], { timeout: 15_000 }).toBeGreaterThan(before[0])
})

test('Der Coach spricht mit seiner Aufnahme, auch ohne Internet', async ({ page, context }) => {
  // Mitzählen, was wirklich abgespielt wird
  await page.addInitScript(() => {
    const w = window as unknown as { gespielt: number[] }
    w.gespielt = []
    const start = AudioBufferSourceNode.prototype.start
    AudioBufferSourceNode.prototype.start = function (...a) { if (this.buffer) w.gespielt.push(this.buffer.duration); return start.apply(this, a) }
  })
  const played = () => page.evaluate(() => (window as unknown as { gespielt: number[] }).gespielt.filter((d) => d > 0.6).length)
  await ready(page)
  await swReady(page)
  await page.reload()
  await page.goto('./#/einstellungen')
  await page.getByRole('radio', { name: /Sherlock/ }).click()
  await expect.poll(played, { timeout: 15_000 }).toBeGreaterThan(0)
  await expect.poll(() => page.evaluate(async () => (await (await caches.open('stimmen-v1')).keys()).map((r) => r.url).join())).toMatch(/stimmen\/sherlock-\w+\.bin/)
  await context.setOffline(true)
  await page.reload()
  await page.getByRole('button', { name: 'Anhören' }).click()
  await expect.poll(played, { timeout: 15_000 }).toBeGreaterThan(0)
  await context.setOffline(false)
})

test('Name in den Einstellungen: Neue Partien kommen danach immer von allein', async ({ page }) => {
  const game = (id: string, date: string, white: string) => `[Site "https://lichess.org/${id}"]\n[White "${white}"]\n[Black "Bert"]\n[Result "1-0"]\n[UTCDate "${date}"]\n[UTCTime "10:00:00"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0`
  let games = [game('aaaaaaaa', '2026.03.04', 'Anna')]
  await page.route('https://lichess.org/api/games/user/**', (r) => r.fulfill({ body: games.join('\n\n'), contentType: 'application/x-chess-pgn', headers: { 'access-control-allow-origin': '*' } }))
  await page.route('https://api.chess.com/**', (r) => r.fulfill({ status: 404, body: '{}', headers: { 'access-control-allow-origin': '*' } }))
  await ready(page)
  await page.goto('./#/einstellungen')
  await page.getByLabel('Name bei Lichess').fill('https://lichess.org/@/Bert')
  await page.getByLabel('Name bei Chess.com').fill('gibtsnicht')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText(/Zuletzt geprüft um .* Uhr: 1 neue Partie\./)).toBeVisible()
  await expect(page.getByText('Diesen Benutzernamen gibt es bei Chess.com nicht.')).toBeVisible()
  await expect(page.getByLabel('Name bei Lichess')).toHaveValue('Bert')
  // Später: App neu öffnen, ohne etwas anzutippen
  games = [game('bbbbbbbb', '2026.03.06', 'Clara'), ...games]
  await page.evaluate(() => new Promise<void>((done) => {
    const open = indexedDB.open('schach-trainer')
    open.onsuccess = () => {
      const t = open.result.transaction('kv', 'readwrite')
      t.objectStore('kv').delete('partien:automatisch')
      t.oncomplete = () => { open.result.close(); done() }
    }
  }))
  await page.goto('./#/partien')
  await page.reload()
  await expect(page.getByRole('link', { name: /gegen Clara/ })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByRole('link', { name: /gegen Anna/ })).toHaveCount(1)
  await expect(page.getByText('Neue Partien von Bert kommen von allein.', { exact: false })).toBeVisible()
})

test('Gerade bei Chess.com gespielt: App nachschauen lassen, oder Link und kopierte Partie sofort einfügen', async ({ page, context }) => {
  test.setTimeout(90_000)
  const game = (n: number, white: string, last = 'Qxf7#') => `[Event "Live Chess"]\n[Site "Chess.com"]\n[White "${white}"]\n[Black "Bert"]\n[Result "1-0"]\n[UTCDate "2026.03.0${n}"]\n[UTCTime "10:00:00"]\n[Link "https://www.chess.com/game/live/${n}"]\n\n1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. ${last} 1-0`
  let games: { pgn: string; rules: string; end_time: number }[] = []
  const fertig = (n: number, white: string, last?: string) => { games = [...games, { pgn: game(n, white, last), rules: 'chess', end_time: Date.parse(`2026-03-0${n}T10:20:00Z`) / 1000 }] }
  const month = new Date().toISOString().slice(0, 7).replace('-', '/')
  await page.route('https://api.chess.com/**', (r) => r.fulfill({ json: r.request().url().endsWith('archives') ? { archives: [] } : { games: r.request().url().endsWith(month) ? games : [] }, headers: { 'access-control-allow-origin': '*' } }))
  await context.grantPermissions(['clipboard-read', 'clipboard-write'])
  await ready(page)
  await page.goto('./#/einstellungen')
  await page.getByLabel('Name bei Chess.com').fill('bert')
  await page.getByRole('button', { name: 'Speichern', exact: true }).click()
  await expect(page.getByText(/keine neuen Partien/)).toBeVisible()
  await page.goto('./#/partien')
  // Die Partie kommt bei Chess.com an, während die App offen ist: ohne Tippen da
  fertig(4, 'Anna')
  await expect(page.getByRole('link', { name: /gegen Anna/ })).toBeVisible({ timeout: 45_000 })
  fertig(5, 'Clara', 'Qxe5+')
  await page.getByRole('button', { name: 'Jetzt suchen' }).click()
  await expect(page.getByRole('link', { name: /gegen Clara/ })).toBeVisible()
  // Der geteilte Link reicht: Die Partie kommt aus der Liste des Gegners
  const copy = (t: string) => page.evaluate((x) => navigator.clipboard.writeText(x), t)
  await page.route('https://api.chess.com/pub/player/emil/**', (r) => r.fulfill({ json: { games: [{ url: 'https://www.chess.com/game/live/7', pgn: game(7, 'Emil', 'Qxe5+'), rules: 'chess', end_time: Date.parse('2026-03-07T10:20:00Z') / 1000, accuracies: { white: 71.4, black: 64.8 } }] }, headers: { 'access-control-allow-origin': '*' } }))
  await copy('Schauen Sie sich dieses #Schachspiel an: Emil gegen Bert - https://www.chess.com/game/7')
  await page.getByRole('button', { name: 'Link oder Partie einfügen' }).click()
  await expect(page.getByText('Emil – Bert')).toBeVisible()
  // Dort schon ausgewertet: Es gilt der echte Wert, nicht unsere Schätzung
  await expect(page.getByRole('row', { name: /^Genauigkeit ?von Chess\.com 65 % 71 %$/ })).toBeVisible({ timeout: 60_000 })
  await page.goto('./#/partien')
  await copy('https://lichess.org/abcdefgh')
  await page.getByRole('button', { name: 'Link oder Partie einfügen' }).click()
  await expect(page.getByText('Diesen Link kennt die App nicht.', { exact: false })).toBeVisible()
  await copy(game(6, 'Dora'))
  await page.getByRole('button', { name: 'Link oder Partie einfügen' }).click()
  await expect(page.getByText('Dora – Bert')).toBeVisible()
  await expect(page.getByRole('row', { name: /^Genauigkeit/ })).toBeVisible({ timeout: 60_000 })
  // Später kommt dieselbe Partie auch von Chess.com: nicht doppelt
  fertig(6, 'Dora')
  await page.goto('./#/partien')
  await page.getByRole('button', { name: 'Jetzt suchen' }).click()
  await expect(page.getByRole('button', { name: 'Jetzt suchen' })).toBeEnabled()
  await expect(page.getByRole('link', { name: /gegen Dora/ })).toHaveCount(1)
})

test('Theorie verlassen: in der Partie sehen, den üblichen Zug zeigen lassen und gleich üben', async ({ page }) => {
  test.setTimeout(120_000)
  await ready(page)
  await page.goto('./#/partien')
  await page.getByRole('radio', { name: 'PGN' }).click()
  await page.getByLabel('Dein Name in der Partie').fill('Bert')
  await page.getByLabel('PGN-Text').fill('[White "Anna"]\n[Black "Bert"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 f6 3. Nxe5 fxe5 4. Qh5+ Ke7 5. Qxe5+ Kf7 6. Bc4+ 1-0')
  await page.getByRole('button', { name: 'Laden', exact: true }).click()
  await page.getByRole('link', { name: /gegen Anna/ }).click()
  const box = page.getByRole('region', { name: 'Eröffnung' })
  await expect(box.getByText('In Zug 2 hast du die Theorie verlassen. Üblich ist: Springer nach c6.')).toBeVisible({ timeout: 60_000 })
  await box.getByRole('link', { name: 'Ansehen' }).click()
  await expect(page.getByText('Du: Bauer nach f6')).toBeVisible()
  await expect(page.getByText('Die Theorie spielt hier: Springer nach c6.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: '★ Theorie zeigen' }).click()
  await expect(page.getByRole('region', { name: 'So geht die Theorie weiter' }).getByText('Du: Springer nach c6')).toBeVisible()
  // Unter „Eröffnungen“ steht dieselbe Stelle zum Üben
  await page.goto('./#/eroeffnungen')
  await expect(page.getByText('Statt Bauer nach f6 besser Springer nach c6')).toBeVisible()
  await page.getByRole('link', { name: /^Üben .*Zug 2$/ }).click()
  // Ansehen: fängt gleich an der Stelle an. Danach alles aus dem Kopf, vom ersten Zug an.
  await expect(page.getByText('Spiele: Springer nach c6')).toBeVisible({ timeout: 10_000 })
  const recall = page.getByRole('button', { name: 'Aus dem Kopf spielen' })
  const mine = new Map<string, string>([['rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b', 'e7e5']])
  const task = page.getByText(/^Spiele: /)
  while (await task.or(recall).first().waitFor({ timeout: 10_000 }).then(() => task.isVisible())) {
    const fen = (await fenOf(page))!, words = (await task.innerText()).replace('Spiele: ', '')
    const m = new Chess(fen).moves({ verbose: true }).find((x) => moveWords(x) === words)!
    mine.set(fen.split(' ').slice(0, 2).join(' '), m.from + m.to)
    await move(page, m.from + m.to)
    await expect.poll(() => fenOf(page)).not.toBe(fen)
  }
  await recall.click()
  const done = page.getByText('Theorie geübt'), ask = page.getByText('Welcher Zug kommt jetzt?')
  while (await ask.or(done).first().waitFor({ timeout: 10_000 }).then(() => ask.isVisible())) {
    const fen = (await fenOf(page))!
    await move(page, mine.get(fen.split(' ').slice(0, 2).join(' '))!)
    await expect.poll(() => fenOf(page)).not.toBe(fen)
  }
  await expect(page.getByText('Alles richtig.', { exact: false })).toBeVisible()
  await page.getByRole('button', { name: 'Weiter', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Eröffnungen', exact: true })).toBeVisible()
})
