# Schach-Trainer

Persönliche Trainings-App (PWA): findet Schwächen, übt genau diese und wiederholt rechtzeitig. Alles läuft im Browser, alle Daten bleiben auf dem Gerät.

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

**Umzug auf eine neue Adresse:** Der Lernstand liegt im Browser und gehört zur Adresse. Vorher auf der alten Seite *Einstellungen → Sicherung speichern*, danach auf der neuen Seite *Sicherung laden*.

**In ein anderes Repository umziehen:** *Settings → General → Transfer ownership* nimmt Verlauf und Einstellungen mit. Danach unter *Settings → Collaborators* die Mitarbeitenden einladen und den Link „Quelltext“ in `src/pages/Settings.tsx` anpassen.

## Zu zweit arbeiten

Jede Person arbeitet auf einem eigenen Branch und führt ihn über einen Pull Request nach `main` zusammen. Alle, die die Seite öffnen, haben ihren eigenen Lernstand auf ihrem Gerät. Regeln für den Code stehen in `CLAUDE.md`.

Lizenz: GPL-3.0-or-later. Hinweise zu allen Bestandteilen: `public/LICENSES.txt`.
