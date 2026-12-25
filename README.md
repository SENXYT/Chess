# Schach-Trainer

Persönliche Trainings-App (PWA): findet Schwächen, übt genau diese und wiederholt rechtzeitig. Alles läuft im Browser. Daten liegen auf dem Gerät und auf Wunsch zusätzlich in einem Konto.

```bash
npm install
npm run dev        # zum Entwickeln
npm run build      # fertige Seite in dist/
npm run preview    # fertige Seite ansehen (http://localhost:4173)
```

## Veröffentlichen

**GitHub Pages:** In den Repository-Einstellungen unter *Pages* als Quelle „GitHub Actions“ wählen. Danach wird jeder Stand auf `main` automatisch veröffentlicht.

**Eigener Webhost:** Die App ist eine fertige statische Seite. Sie braucht kein PHP, keine Datenbank und keinen Node-Server.

| Einstellung beim Host | Wert |
|---|---|
| Befehl zum Bauen | `npm ci && npm run build` |
| Ordner zum Veröffentlichen | `dist` |
| Node-Version | 22 |
| Umgebungsvariablen | keine |

- Kann sich der Host mit GitHub verbinden und selbst bauen (z. B. Netlify, Vercel, Cloudflare Pages), reichen diese Werte. Jeder Push auf `main` geht dann von allein online.
- Ein klassisches Webspace-Paket baut meist nicht selbst. Dann den Inhalt von `dist/` hochladen, von Hand oder mit einer GitHub-Action per FTP/SFTP. Zugangsdaten gehören dabei in *Settings → Secrets*, nie in den Code.
- Die Seite muss über **HTTPS** laufen, sonst lässt sie sich nicht installieren und geht nicht offline. Ein Unterordner (`example.org/schach/`) ist in Ordnung.
- `.wasm`-Dateien müssen als `application/wasm` ausgeliefert werden. Das ist bei fast allen Hosts Standard.

**Umzug auf eine neue Adresse:** Der Lernstand liegt im Browser und gehört zur Adresse. Mit Konto: auf der neuen Seite einfach anmelden. Ohne Konto: vorher auf der alten Seite *Einstellungen → Sicherung speichern*, danach auf der neuen Seite *Sicherung laden*.

**In ein anderes Repository umziehen:** *Settings → General → Transfer ownership* nimmt Verlauf und Einstellungen mit. Danach unter *Settings → Collaborators* die Mitarbeitenden einladen und den Link „Quelltext“ in `src/pages/Settings.tsx` anpassen.

## Konten

Mit einem Konto (E-Mail und Passwort) liegen Fortschritt, Partien, eigene Varianten und Einstellungen im Internet und gleichen sich zwischen Geräten ab. Die App bleibt offline benutzbar. Als Speicher dient [Firebase](https://firebase.google.com). Welches Firebase-Projekt benutzt wird, steht in `src/konto-config.ts`. Mit dem Wert `null` zeigt die App nichts von Konten.

**Ein eigenes Firebase-Projekt einrichten** (Tarif „Spark“, kostenlos, ohne Zahlungsdaten; Bezeichnungen in der Konsole können leicht abweichen):

1. Auf <https://console.firebase.google.com> ein Projekt anlegen. Google Analytics wird nicht gebraucht.
2. *Authentication → Sign-in method*: **E-Mail/Passwort** aktivieren.
3. *Firestore Database → Datenbank erstellen*: Standort `europe-west3` (Frankfurt), **Produktionsmodus**. Der Standort lässt sich später nicht ändern.
4. Dort unter *Regeln* den Inhalt von `firestore.rules` einfügen und veröffentlichen. Ohne diese Regeln lehnt der Speicher alles ab.
5. Platz sparen: In der [Google-Cloud-Konsole](https://console.cloud.google.com/firestore/databases) die Datenbank öffnen, *Indexes → Automatic → Add exemption*: Sammlung `daten`, Feld `d`, alle Haken aus. Die App sucht nie in diesem Feld, die Suchliste dafür kostet sonst rund die Hälfte des Platzes ([Anleitung](https://docs.cloud.google.com/firestore/native/docs/standard-indexing)).
6. *Projekteinstellungen → Meine Apps → Web-App (`</>`)* registrieren, ohne Hosting. Die Werte `apiKey`, `authDomain`, `projectId` und `appId` in `src/konto-config.ts` eintragen. Sie sind nicht geheim.

Kostenlos sind derzeit 50.000 Lese- und 20.000 Schreibvorgänge am Tag und 1 GB Speicher ([Grenzen](https://firebase.google.com/docs/firestore/quotas)). Ein Trainingstag braucht einige Hundert Schreibvorgänge. Ist die Grenze erreicht, bleibt alles auf dem Gerät und wird später gesendet.

Wer die Seite für andere öffnet, speichert deren E-Mail-Adressen und braucht dafür in der EU eine Datenschutzerklärung.

**Testen ohne echtes Projekt:** `npm run e2e:konto` startet den Firebase-Emulator (braucht Java 21) und prüft Anmelden, Abgleich, Löschen und die Zugriffsregeln.

## Stimmen der Coaches

Die Stimmen sind fertige Aufnahmen in `public/stimmen` (je Coach rund 5 MB, geladen wird nur der gewählte). Erzeugt hat sie das freie Sprachmodell [Qwen3-TTS](https://huggingface.co/Qwen/Qwen3-TTS-12Hz-1.7B-Base) mit `npm run stimmen`. Kosten und geheime Schlüssel gibt es dadurch keine.

- **Neue Sprüche** (`src/data/coaches.ts`) oder Erklärsätze (`src/data/stimmen-saetze.ts`): danach `npm run stimmen`. Aufgenommen wird nur, was noch fehlt. Was keine Aufnahme hat, bleibt stumm.
- **Andere Stimme:** Beschreibung in `scripts/stimmen/stimmen.json` ändern, damit in Qwen3-TTS (VoiceDesign) eine neue Probe erzeugen und als `scripts/stimmen/<coach>.mp3` ablegen. Danach `npm run stimmen -- neu <coach>`.
- **Andere Quelle, z. B. ElevenLabs:** Die Aufnahmen als WAV in den Zwischenspeicher `scripts/stimmen/cache/<coach>/` legen (Dateiname siehe `key` in `aufnehmen.py`) und `npm run stimmen -- packen` ausführen. An der App selbst ändert sich nichts. Der Schlüssel eines bezahlten Dienstes darf nie in die Seite, dort könnte ihn jeder auslesen.

## Zu zweit arbeiten

Jede Person arbeitet auf einem eigenen Branch und führt ihn über einen Pull Request nach `main` zusammen. Alle, die die Seite öffnen, haben ihren eigenen Lernstand auf ihrem Gerät und in ihrem eigenen Konto. Regeln für den Code stehen in `CLAUDE.md`.

Lizenz: GPL-3.0-or-later. Hinweise zu allen Bestandteilen: `public/LICENSES.txt`.
