import type { Color } from './chess'

/** Ausschnitt eines Bretts, gezählt vom Feld oben links aus Sicht des Spielers */
export interface View { x: number; y: number; cols: number; rows: number }
export interface Placed { type: string; color: Color; x: number; y: number }

export function placed(fen: string, side: Color = 'w'): Placed[] {
  const out: Placed[] = []
  fen.split(' ')[0]!.split('/').forEach((row, r) => {
    let f = 0
    for (const c of row) {
      if (/\d/.test(c)) { f += Number(c); continue }
      out.push({ type: c.toLowerCase(), color: c === c.toLowerCase() ? 'b' : 'w', x: side === 'w' ? f : 7 - f, y: side === 'w' ? r : 7 - r })
      f++
    }
  })
  return out
}

export function at(square: string, side: Color = 'w'): { x: number; y: number } {
  const f = square.charCodeAt(0) - 97
  const r = 8 - Number(square[1])
  return side === 'w' ? { x: f, y: r } : { x: 7 - f, y: 7 - r }
}

/** Sucht den Ausschnitt, in dem am meisten los ist. Die Felder in `must` sind immer dabei, wenn sie hineinpassen. */
export function busiest(fen: string, cols: number, rows: number, side: Color = 'w', must: string[] = []): View {
  const men = placed(fen, side)
  const need = must.map((s) => at(s, side))
  const inside = (v: View, p: { x: number; y: number }) => p.x >= v.x && p.x < v.x + cols && p.y >= v.y && p.y < v.y + rows
  let best: View = { x: 0, y: 0, cols, rows }
  let top = -1
  for (let y = 0; y <= 8 - rows; y++)
    for (let x = 0; x <= 8 - cols; x++) {
      const v = { x, y, cols, rows }
      // Könige zählen etwas mehr: Um sie dreht sich die Stellung.
      const score = need.filter((p) => inside(v, p)).length * 100 + men.filter((p) => inside(v, p)).reduce((n, p) => n + (p.type === 'k' ? 2 : 1), 0)
      if (score > top) { top = score; best = v }
    }
  return best
}

/**
 * Ausschnitt für einen Platz, der `ratio`-mal so hoch wie breit ist. Eine angeschnittene Reihe füllt den Rest auf.
 * `bottom` = unten bündig, weil die wichtigen Felder am unteren Rand liegen.
 */
export function tall(fen: string, cols: number, ratio: number, side: Color, focus: string[]): { view: [number, number]; rows: number; bottom: boolean } {
  const whole = Math.max(1, Math.min(8, Math.floor(cols * ratio + 0.01)))
  const v = busiest(fen, cols, whole, side, focus)
  if (cols * ratio <= whole + 0.01 || whole === 8) return { view: [v.x, v.y], rows: whole, bottom: false }
  const bottom = v.y + whole >= 8
  return { view: [v.x, bottom ? v.y - 1 : v.y], rows: whole + 1, bottom }
}
