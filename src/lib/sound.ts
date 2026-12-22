/** Kurze, selbst erzeugte Töne – keine Audiodateien nötig. */
let ctx: AudioContext | null = null
let enabled = true
export const setSound = (on: boolean) => {
  enabled = on
}

function tone(freq: number, start: number, len: number, gain: number, type: OscillatorType = 'sine') {
  if (!ctx) return
  const o = ctx.createOscillator()
  const g = ctx.createGain()
  o.type = type
  o.frequency.value = freq
  const t = ctx.currentTime + start
  g.gain.setValueAtTime(0, t)
  g.gain.linearRampToValueAtTime(gain, t + 0.005)
  g.gain.exponentialRampToValueAtTime(0.0001, t + len)
  o.connect(g).connect(ctx.destination)
  o.start(t)
  o.stop(t + len)
}

export function play(kind: 'move' | 'capture' | 'good' | 'bad') {
  if (!enabled || typeof AudioContext === 'undefined') return
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    if (kind === 'move') tone(210, 0, 0.07, 0.18, 'triangle')
    if (kind === 'capture') {
      tone(170, 0, 0.09, 0.22, 'triangle')
      tone(330, 0.015, 0.05, 0.08, 'square')
    }
    if (kind === 'good') {
      tone(523, 0, 0.12, 0.1)
      tone(784, 0.09, 0.2, 0.1)
    }
    if (kind === 'bad') tone(150, 0, 0.22, 0.14, 'triangle')
  } catch {
    /* Ton ist nie wichtig genug, um die Übung zu stören */
  }
}
