import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  base: './',
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['icons/*.png', 'icons/*.svg'],
      manifest: {
        name: 'Schach-Trainer',
        short_name: 'Schach',
        description: 'Schwächen finden, gezielt üben, rechtzeitig wiederholen.',
        lang: 'de',
        display: 'standalone',
        orientation: 'any',
        start_url: './',
        scope: './',
        background_color: '#ffffff',
        theme_color: '#21503f',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // App, Stockfish und Eröffnungsnamen sofort; Aufgaben nach Bedarf (und vorab rund um die eigene Wertung).
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,wasm}', 'data/openings.json', 'data/theorie.json', 'data/antworten.json', 'puzzles/manifest.json'],
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.includes('/puzzles/'),
            handler: 'CacheFirst',
            options: { cacheName: 'aufgaben-v1', cacheableResponse: { statuses: [200] } },
          },
          {
            // Stimmen der Coaches: Der Dateiname enthält eine Prüfsumme, alte Fassungen fallen nach und nach heraus.
            urlPattern: ({ url }) => url.pathname.includes('/stimmen/'),
            handler: 'CacheFirst',
            options: { cacheName: 'stimmen-v1', cacheableResponse: { statuses: [200] }, expiration: { maxEntries: 10 } },
          },
        ],
      },
    }),
  ],
  test: { include: ['tests/**/*.test.ts'], environment: 'node', setupFiles: ['tests/setup.ts'] },
})
