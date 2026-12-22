// Kopiert Stockfish (lite-single) samt Lizenz aus npm nach public/engine.
import { copyFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const src = join(root, 'node_modules/stockfish')
const out = join(root, 'public/engine')
mkdirSync(out, { recursive: true })
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync(join(src, 'bin', f), join(out, f))
copyFileSync(join(src, 'Copying.txt'), join(out, 'LICENSE.txt'))
