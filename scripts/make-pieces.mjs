// Erzeugt den eigenen Figurensatz „Linie“ (selbst gezeichnet, Lizenz wie das Projekt) und die App-Symbole.
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const base = '<path d="M12 38.5h21v-4.5h-21z"/>'
const shapes = {
  pawn: `<path d="M15 34c3.5-3 5-7 5-12h5c0 5 1.500 9 5 12z"/><circle cx="22.500" cy="16.500" r="6"/>${base}`,
  rook: `<path d="M15 34l1-15h13l1 15z"/><path d="M12.500 8.500h4.500v3.500h3.300v-3.500h4.400v3.500h3.300v-3.500h4.500v8.500l-3.500 3h-13l-3.500-3z"/>${base}`,
  bishop: `<path d="M17.500 34c.8-2 .8-4-.5-6-2-2.500-3-4.500-3-7 0-5 4-8.500 8.500-12.500 4.500 4 8.500 7.500 8.500 12.500 0 2.500-1 4.500-3 7-1.300 2-1.300 4-.5 6z"/><circle cx="22.500" cy="7" r="2.600"/><path d="M22.500 15.500v8M18.700 19.300h7.600" fill="none" class="d"/>${base}`,
  knight: `<path d="M14 34c0-7 5.500-9 6-13.500-2 1.200-3.500 1.600-5.500 3.700-1.500 1.600-4.800 1.300-5.300-1.700-.3-2 5-6.500 6.300-10.500l-.5-5 4 3c9-.5 14.500 6 14.500 15 0 4-.5 6-.5 9z"/><circle cx="18.300" cy="14.600" r="1.100" class="e"/>${base}`,
  queen: `<path d="M14.500 34l-5-18 7 6 6-12.500 6 12.500 7-6-5 18z"/><circle cx="8.800" cy="14" r="2.500"/><circle cx="22.500" cy="8" r="2.700"/><circle cx="36.200" cy="14" r="2.500"/>${base}`,
  king: `<path d="M22.500 4v14M18.500 8.500h8" fill="none" class="c"/><path d="M14 34c-4.500-4.500-6-8.500-5-12.500 1.200-4.800 8.500-6.500 13.500-.8 5-5.700 12.300-4 13.500.8 1 4-.5 8-5 12.500z"/><path d="M22.500 21v8" fill="none" class="d"/>${base}`,
}
const svg = (role, white) => {
  const [fill, line, det] = white ? ['#fbfaf5', '#1d2b2e', '#1d2b2e'] : ['#24363a', '#0b1315', '#dfe8e8']
  const body = shapes[role]
    .replace(/class="d"/g, `stroke="${det}"`).replace(/class="e"/g, `fill="${det}" stroke="none"`)
    .replace(/class="c"/g, `stroke="${white ? line : fill}" stroke-width="3"`)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 45 45"><g fill="${fill}" stroke="${line}" stroke-width="1.600" stroke-linejoin="round" stroke-linecap="round">${body}</g></svg>`.replace(/(\.\d*?[1-9])0+(?=\D)/g, '$1')
}
let css = '/* Erzeugt von scripts/make-pieces.mjs – nicht von Hand ändern. */\n'
for (const role of Object.keys(shapes)) for (const c of ['white', 'black'])
  css += `[data-pieces='linie'] piece.${role}.${c}{background-image:url("data:image/svg+xml,${encodeURIComponent(svg(role, c === 'white')).replace(/%20/g, ' ').replace(/%3D/g, '=').replace(/%2F/g, '/').replace(/%22/g, "'")}")!important}\n`
writeFileSync(join(root, 'src/pieces-linie.css'), css)

const icon = (pad) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><rect width="512" height="512" rx="${pad ? 0 : 112}" fill="#0f4f52"/><g transform="translate(${pad ? 111 : 76} ${pad ? 106 : 66}) scale(${pad ? 6.45 : 8})" fill="#f4f7f6" stroke="#f4f7f6" stroke-width="1" stroke-linejoin="round">${shapes.knight.replace('class="e"', 'fill="#0f4f52" stroke="none"')}</g></svg>`
mkdirSync(join(root, 'public/icons'), { recursive: true })
writeFileSync(join(root, 'public/icons/icon.svg'), icon(false))
const { chromium } = await import('@playwright/test')
const b = await chromium.launch()
for (const [name, size, pad] of [['icon-192', 192, false], ['icon-512', 512, false], ['maskable-512', 512, true], ['apple-touch-icon', 180, true]]) {
  const p = await b.newPage({ viewport: { width: size, height: size } })
  await p.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${icon(pad)}`)
  await p.screenshot({ path: join(root, `public/icons/${name}.png`), omitBackground: true })
}
const p = await b.newPage({ viewport: { width: 720, height: 240 } })
await p.setContent(`<body style="margin:0;background:#8aa5aa">${['white', 'black'].map((c) => '<div>' + Object.keys(shapes).map((r) => svg(r, c === 'white').replace('<svg', '<svg width=120 height=120')).join('') + '</div>').join('')}`)
if (process.argv[2]) await p.screenshot({ path: process.argv[2] })
await b.close()
