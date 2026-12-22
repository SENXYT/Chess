# Schach-Trainer – Regeln für die Arbeit am Projekt

Persönliche Schach-Trainings-App (PWA) für genau einen Nutzer (Start: ca. 500 Elo). Kein Server, kein Login.

## Unverhandelbar
- **Oberfläche komplett Deutsch**, einfache Sprache, keine unerklärten Fachbegriffe. Figuren in der Anzeige: K D T L S (`toGerman()` in `src/lib/chess.ts`). Intern und beim PGN-Export immer englische Notation.
- **Nichts erfinden:** Aufgaben, Partien und Statistiken kommen nur aus echten Quellen (Lichess-Datenbank, eigene Partien). Erklärungen in der Analyse nur aus prüfbaren Fakten (`src/lib/facts.ts`). Ohne klaren Grund: nur die beste Variante zeigen.
- **Keine Platzhalter**, keine Knöpfe ohne Funktion, kein „kommt bald“.
- **Offline zuerst:** Nach dem ersten Laden müssen Training und Computergegner im Flugmodus laufen.
- Richtig/Falsch nie nur über Farbe zeigen (immer Symbol + Text).
- Keine Seitenbewertung ohne genug Daten: „Noch zu wenig Daten“.

## Technik
- React + TypeScript strict + Vite + Tailwind 4; `chess.js` (Regeln), `@lichess-org/chessground` (Brett, gepflegter Nachfolger von `chessground`), `stockfish` lite-single im Worker, `ts-fsrs`, Dexie.
- Statischer Build, relative Pfade (`base: './'`) und Hash-Router, damit GitHub Pages ohne Umwege geht.
- Logik gehört nach `src/lib` (ohne React, testbar), Inhalte nach `src/data`, Oberfläche nach `src/components` und `src/pages`.
- Es gibt **eine** Engine-Instanz (`src/lib/engine.ts`) mit Warteschlange: Spiel/Training hat Vorrang vor der Hintergrundanalyse.
- Datenbankschema (`src/lib/db.ts`): Änderungen nur mit neuer Dexie-Version; neue Tabellen landen automatisch im Backup.
- Stellungsschlüssel ist `posKey(fen)` (erste vier FEN-Felder) – so werden Zugumstellungen erkannt.
- Zeitlogik: `now` immer als Parameter hereinreichen, damit sie testbar bleibt. Ein Trainingstag beginnt um 4 Uhr Ortszeit.
- Lichess-Aufgaben: FEN ist die Stellung VOR dem gegnerischen Zug; der erste Zug wird automatisch gespielt. Bei Matt in 1 zählt jedes Matt.

## Befehle
- `npm run dev` / `npm run build` / `npm run preview`
- `npm run typecheck`, `npm test`, `npm run e2e`
- `npm run check:content` – prüft alle Eröffnungsvarianten und Endspiele mit Stockfish. Nach jeder Änderung in `src/data` ausführen.
- `npm run check:bot` – prüft, ob die Stufen des Computergegners der Reihe nach stärker werden.
- `npm run data:puzzles` – baut `public/puzzles` aus der Lichess-Datenbank; `npm run data:openings` – Eröffnungsnamen.

## Vor jedem Commit
Typprüfung, Tests, Build; bei Oberflächenänderungen im Browser bei 390 × 844 und am Desktop ansehen.
