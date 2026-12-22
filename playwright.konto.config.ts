import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/** Konten gegen den Firebase-Emulator (braucht Java 21, kein echtes Firebase-Projekt). Start: npm run e2e:konto */
export default defineConfig({
  ...base,
  testDir: 'e2e-konto',
  use: { ...base.use, baseURL: 'http://localhost:4174/' },
  webServer: [
    {
      command: 'npx -y firebase-tools@14 emulators:start --project demo-schach',
      // Nicht auf einen Port warten: Anmeldung und Speicher sind verschieden schnell bereit.
      wait: { stdout: /All emulators ready/ },
      gracefulShutdown: { signal: 'SIGINT', timeout: 15_000 }, // sonst bleibt der Java-Prozess liegen
      timeout: 120_000,
    },
    { command: 'npx vite preview --outDir dist-konto --port 4174 --strictPort --bypass-lock', url: 'http://localhost:4174/', reuseExistingServer: true },
  ],
})
