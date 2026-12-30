# Plan

Status: ☐ offen · ◐ in Arbeit · ☑ fertig

1. ☑ **Grundgerüst** – Brett, Datenbank, PWA, Stockfish im Worker
2. ☑ **Taktik** – Aufgabenimport, Training, Wiederholung, Patzer-Check, Zeitmodus
3. ☑ **Eröffnungstrainer** – vier Start-Eröffnungen, drei Modi, eigene Varianten, Prüfskript
4. ☑ **Partien** – Import, Hintergrundanalyse, Lernen aus eigenen Fehlern
5. ☑ **Einstufung, Schwächen, Tagesplan**
6. ☑ **Computergegner und Endspiele**
7. ☑ **Auffrischen, freischaltbare Eröffnungen, Fortschritt, Feinschliff**
8. ☑ **Rückmeldungen nach dem ersten Einsatz** – Pfeile und Worte statt Kurzschrift, Folgen zum Abspielen, Begründungen für schlechte und bessere Züge, Zugarten mit Sprung zum Zug, Genauigkeit nah an Chess.com, Antwort des Gegners nach falschem Zug, Brett ohne Zurückspringen, Tipp und „Was droht?“ gegen den Computer, Felder finden
9. ☑ **Konten** – Anmelden, Abgleich zwischen Geräten, Konto löschen (README, Abschnitt „Konten“)
10. ☑ **Aufräumen und Platz sparen** – Partien auswählen und löschen, Fehler-Übungen in kleinen Mengen, drei Fragen überarbeitet, Konto gepackt, Anleitung für den Lichess-Schlüssel
11. ☑ **Coaches und neues Aussehen** – Frieda, Konrad und Jojo mit Vorlesen, Partie und Fortschritt mit Überblick zuerst, Tagesplan als Weg über das Brett, Zahl der Fehler-Übungen frei wählbar
12. ☑ **Mehr Coaches, echte Stimmen, Partie durchgehen** – acht bekannte Figuren, aufgenommene Stimmen, der Coach führt durch die eigene Partie
13. ☑ **Eröffnungen nach eigener Auswahl** – „Kann ich“, „Lernen“, „Später“, auch je Variante; von vorn anfangen; Coaches, die von selbst sprechen und sich nicht wiederholen
14. ☑ **Coach-System nach dem Vorbild von Chess.com** – gegen den Coach spielen mit Rückmeldung zu jedem Zug, Partie Zug für Zug mit Coach durchgehen, „Noch einmal“ und „Bester Zug“, Ziel bei Aufgaben, Coach überall antippen und wechseln
15. ☑ **Ruhiger Aufgabenstart** – die Lösung blitzt beim Wechsel zur nächsten Aufgabe nicht mehr auf, neue Bretter stehen sofort richtig
16. ☑ **Neues Aussehen „Brett“ und einfacheres Menü** – vier Menüpunkte, „Üben“ mit einem Bild je Bereich, „Spielen“ mit allem auf einer Seite, „Ich“ mit Fortschritt und Einstellungen, Knöpfe bei Übungen immer unten
17. ☑ **Partien automatisch laden** – Namen bei Lichess und Chess.com einmal eintragen, neue Partien kommen dann von allein

## Entscheidungen
- Stimmen werden einmal vorab aufgenommen (Qwen3-TTS) statt live über ElevenLabs: kostenlos, offline, kein geheimer Schlüssel auf der Seite. Wer eine andere Quelle will, ersetzt nur die Aufnahmen.
- Coaches stammen aus rechtefreien Büchern und Sagen, weil die Seite öffentlich ist.
- Coaches haben feste Sprüche, keine KI: kostenlos, offline, und sie können nichts Falsches über eine Stellung behaupten.
- Drei Fragen: Bei „ungedeckt“ zählen auch Bauern. Verlangt wird nur, was man schlagen oder mit dem nächsten Zug angreifen kann; der Turm in der Ecke hinter seinem Bauern ist freiwillig. Die frühere Frage nach allen Schachs und Schlagzügen ist weg, weil die meisten davon schlecht waren.
- Kein gemeinsamer Lichess-Schlüssel für alle: Er stünde für jeden lesbar in der Seite.
- `@lichess-org/chessground` statt `chessground`: gleiches Brett, aber die aktuell gepflegte Fassung.
- Aufgaben liegen in kleinen JSON-Dateien je 100 Wertungspunkte; die Dateien rund um die eigene Wertung werden im Hintergrund für den Flugmodus gespeichert.
- Karten im Eröffnungstrainer hängen an Stellung **und** erwartetem Zug. So bleibt 1.e4 (Schottisch) von 1.d4 (London) unterscheidbar, Zugumstellungen fallen trotzdem zusammen.
- Lichess-Partien werden ohne Schlüssel geladen. Der Eröffnungs-Explorer von Lichess antwortet ohne Schlüssel mit 401, deshalb ist die Eröffnungsstatistik freiwillig (Einstellungen → Lichess-Schlüssel).
- Lichess und Chess.com können Abrufe ablehnen (Bot-Schutz). Die App nennt dann den Weg über die PGN-Datei.
- Der Tagesplan steht nach dem Start für den Tag fest und wird in der Datenbank fortgesetzt; „Noch eine Runde“ erzeugt einen neuen Plan.
- Stufen 300 bis 1100 des Computergegners sind ein eigenes Verfahren (`src/lib/bot.ts`), geprüft mit `npm run check:bot`. Die Elo-Zahlen sind Schätzwerte.
- Genauigkeit: Chess.com veröffentlicht die Formel nicht. Wurde eine Partie dort ausgewertet (rund jede sechste Partie in einer Stichprobe von 15 000), gibt Chess.com den Wert aber heraus, und die App übernimmt ihn. Für alle anderen schätzen wir. Die Schätzung ist an 206 echte Werte aus 103 Partien (Wertung 200 bis 1500) angepasst und liegt im Mittel 3,4 Punkte daneben (vorher 4,0), bei 27 Partien außerhalb der Anpassung 2,6 (vorher 3,4). In 8 von 206 Fällen sind es mehr als 10. Entscheidend war: Züge in entschiedenen Stellungen zählen nur halb. Gewichtung nach Unruhe wie bei Lichess, Wertung oder Bedenkzeit brachten nichts. Nachgeprüft an 191 weiteren Partien (382 Werte, viele unter 800): im Mittel 3,9 daneben, 74 % höchstens 5, in 27 Fällen mehr als 10. Andere Kurven und Grenzen brachten dort weniger als 0,1, selbst ein Lernverfahren mit 18 Merkmalen kam nur auf 3,6. Mehr ist mit diesen Mitteln nicht drin.
- „Brillant“ gibt es für ein echtes Figurenopfer, das (fast) der beste Zug ist, wenn man nicht ohnehin schon klar gewinnt. Es muss nicht der einzige Weg sein. „Stark“ heißt: einziger guter Zug. Die Bedingungen stehen in `src/lib/special.ts`. In 40 echten Partien unter 1150 bekam etwa jeder 16. Spieler einen brillanten Zug.
- Was als Fehler zählt, hängt von der Spielstärke ab. In 12 649 Lichess-Partien (November 2026) ändert derselbe Vorteil die Gewinnchance bei 800 nur ein Drittel so stark wie bei 2400. Die App nimmt die Mitte zwischen dieser Kurve und der üblichen, sonst wäre selbst eine verschenkte Figur bei Anfängern kein Fehler.
- „Gespielt wie Elo“ geht von der Wertung aus und vergleicht die Genauigkeit mit echten Partien auf diesem Niveau (übliche Abweichung = 200 Punkte). Geprüft an 80 Spielern unter 1150: im Mittel 15 Punkte neben der Wertung, eine einzelne Partie schwankt um etwa 225. Eine Schätzung allein aus der Genauigkeit wäre sinnlos, sie hängt in einer einzelnen Partie kaum mit der Wertung zusammen (0,27).
- Tiefer rechnen lohnt sich für die Zugarten nicht: Ein zweiter Blick mit dreifacher Rechenzeit brachte in 4 Testpartien (202 Züge) keine messbar bessere Übereinstimmung mit einer zehnmal tieferen Rechnung. Genauer wurde es durch die Spielstärke und bessere Gründe.
- Andere Gegnerzüge in Eröffnungen: gezählt in rund 1,73 Millionen Lichess-Partien (November 2026, beide unter 1300, ohne Bullet), Antworten von Stockfish. Ergebnis: 555 Züge, davon 66 klare Fehler. Bei Drachen und Slawisch fand sich auch so kein häufiger Fehler, den man sofort bestrafen kann; dort fehlt deshalb der Übungsknopf. Versucht und verworfen: auch zählen, was nach dem letzten gelernten Zug kommt. So weit kommen Partien unter 1300 fast nie, das brachte insgesamt nur eine Übung.
- Tempo: Bei neuer `REPORT_VERSION` baute die App alle Auswertungen beim Start neu. Gedrosselt auf Handy-Tempo dauerte es bei 40 Partien 38 Sekunden bis zur Startseite. Jetzt läuft das erst danach, in Päckchen zu 25 und mit Pausen: 2 Sekunden bei 200 Partien. `winningCaptures`, `exchange` und `mateInOne` zählen nur noch Züge auf, die in Frage kommen, und `tryMove` merkt sich Züge. Der Rest vom Start sind React, Dexie und das Nachspielen der Eröffnungen.
- Kleine Gründe (`src/lib/quiet.ts`): In 40 echten Anfängerpartien hatten 59 % der ungenauen Züge keinen Grund, nur „Vorher stand es gleich, jetzt …“. Mit nachgezählten kleineren Gründen (vertriebene Figur, Mattdrohung, König muss laufen, Doppelbauern, Springer am Rand, Entwicklung) sind es 36 %. Der Rest bleibt ohne Grund, weil sich nichts sicher zeigen lässt. Ein kleiner Grund macht aus „Ungenau“ nie einen Fehler und erklärt keinen großen Verlust.
- Zugarten am Schluss: In 40 echten Partien galten in entschiedenen Stellungen (ab zehn Bauern Vorsprung oder Matt) 82 % der Züge als „Bester Zug“, die Hälfte davon war gar nicht Stockfishs Zug. Jetzt sind es 46 %. Genauigkeit und geschätzte Elo rechnen unverändert.
- Theorie in Partien: In 40 echten Partien unter 1150 (80 Seiten) verließ man in 39 Fällen selbst zuerst die Theorie und es gab einen guten Theoriezug, meist in Zug 2 bis 4. In 22 davon war der eigene Zug spürbar schlechter. Nur diese (und Gelerntes) stehen unter „Eröffnungen“ zum Üben.
- Taktik wiederholt sich weniger (nachgespielter Monat, 10 oder 20 Minuten am Tag, 60 bis 75 % richtig): Vorher war mehr als die Hälfte der gezeigten Aufgaben alt, und fast jede zweite neue hatte denselben Trick wie eine der letzten 30 (allein „Dame nach h7 matt“ gibt es fast 700-mal). Jetzt ist es etwa ein Fünftel, und gleiche Tricks sind selten.
- Frische Partien von Chess.com kommen nicht sofort: Die öffentliche Schnittstelle liefert zwischengespeicherte Listen (Dezember 2026 gesehen: Kopien von bis zu 25 Minuten Alter), ein Zusatz in der Adresse umgeht das nicht. Deshalb fragt die App nach der Rückkehr oft nach und bietet zusätzlich das Einfügen der kopierten Partie an. Die ganze Partie (PGN) steht dort in der Analyse, und die gibt es ohne Bezahl-Konto nur einmal am Tag. Beim Teilen bekommt man sonst nur den Link. Deshalb reicht jetzt der Link: Er enthält beide Namen und die Nummer, und die Liste des Gegners ist fast immer frisch (geprüft: Partie zwei Minuten nach dem Ende da).
- „Partie durchgehen“ geht Zug für Zug ab dem ersten Zug. Früher sprang „Weiter“ von selbst zum nächsten wichtigen Moment; gab es nur einen kurz vor Schluss, war die Analyse sofort vorbei. Jetzt springt nur noch der eigene Knopf. Ziel sind mindestens sechs wichtige Momente je Partie, wenn sie es hergibt (40 echte Partien: 6 bis 17, meist 7).
- Die Ansicht „Zug für Zug“ ist weg: Sie war überladen und zeigte dasselbe wie „Partie durchgehen“.
- Konten laufen über Firebase: funktioniert mit jedem statischen Host, verschickt E-Mails für vergessene Passwörter selbst und lässt sich vollständig mit einem Emulator testen. Abmelden leert das Gerät, damit sich Daten verschiedener Personen nicht mischen.
- Zusammenarbeit zu zweit läuft über Issues und Pull Requests, nicht mehr direkt auf `main`: Die beiden Claudes sehen ihre Chats nicht, und `main` geht automatisch live. Die Regeln stehen in `CLAUDE.md`.
- Probephase: Fertig Gebautes und Geprüftes wird direkt veröffentlicht, ohne auf Zustimmung zu warten.
- Aussehen: Echte Stellungen statt Zeichnungen und Kästen. Bilder zeigen, worum es geht, und passen sich der gewählten Brettfarbe an. Wer noch das alte blaue Brett hatte, bekommt einmal das Holzbrett; Blau bleibt in den Einstellungen wählbar.
- Kleine Änderungen laufen ohne Issue, nur größere werden vorab angekündigt: weniger Aufwand, und der andere sieht trotzdem früh, woran gebaut wird.
