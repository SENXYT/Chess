# Plan

Status: ☐ offen · ◐ in Arbeit · ☑ fertig

1. ☑ **Grundgerüst** – Brett, Datenbank, PWA, Stockfish im Worker
2. ☑ **Taktik** – Aufgabenimport, Training, Wiederholung, Patzer-Check, Zeitmodus
3. ☑ **Eröffnungstrainer** – vier Start-Eröffnungen, drei Modi, eigene Varianten, Prüfskript
4. ☑ **Partien** – Import, Hintergrundanalyse, Lernen aus eigenen Fehlern
5. ☑ **Einstufung, Schwächen, Tagesplan**
6. ☑ **Computergegner und Endspiele**
7. ☑ **Auffrischen, freischaltbare Eröffnungen, Fortschritt, Feinschliff**

## Entscheidungen
- `@lichess-org/chessground` statt `chessground`: gleiches Brett, aber die aktuell gepflegte Fassung.
- Aufgaben liegen in kleinen JSON-Dateien je 100 Wertungspunkte; die Dateien rund um die eigene Wertung werden im Hintergrund für den Flugmodus gespeichert.
- Karten im Eröffnungstrainer hängen an Stellung **und** erwartetem Zug. So bleibt 1.e4 (Schottisch) von 1.d4 (London) unterscheidbar, Zugumstellungen fallen trotzdem zusammen.
- Lichess-Partien werden ohne Schlüssel geladen. Der Eröffnungs-Explorer von Lichess antwortet ohne Schlüssel mit 401, deshalb ist die Eröffnungsstatistik freiwillig (Einstellungen → Lichess-Schlüssel).
- Lichess und Chess.com können Abrufe ablehnen (Bot-Schutz). Die App nennt dann den Weg über die PGN-Datei.
- Der Tagesplan steht nach dem Start für den Tag fest und wird in der Datenbank fortgesetzt; „Noch eine Runde“ erzeugt einen neuen Plan.
- Stufen 300 bis 1100 des Computergegners sind ein eigenes Verfahren (`src/lib/bot.ts`), geprüft mit `npm run check:bot`. Die Elo-Zahlen sind Schätzwerte.
