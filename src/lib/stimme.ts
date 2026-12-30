import { COACHES, SAY_KEYS, type CoachId } from '../data/coaches'
import { FACTS, VARIANTS } from '../data/stimmen-saetze'
import { coachById, fresh } from './coach'

/**
 * Die Stimmen sind fertige Aufnahmen (public/stimmen), damit sie natürlich klingen und auch ohne Internet laufen.
 * Was keine Aufnahme hat, bleibt stumm. Eine Computerstimme als Ersatz gibt es bewusst nicht.
 */
const OBJ = '((?:den gegnerischen|deinen) (?:Bauern|Springer|Läufer|Turm)|(?:die gegnerische|deine) Dame)'
const turns = (n: string) => ({ 'einem Zug': 'einem Zug', '2 Zügen': 'zwei Zügen', '3 Zügen': 'drei Zügen' })[n] ?? 'mehreren Zügen'
const RULES: [RegExp, string | ((m: RegExpMatchArray) => string)][] = [
  [new RegExp(`^(Du kannst|Du konntest|Der Gegner kann|Danach kann ich) ${OBJ} .*schlagen`), (m) => `${m[1]} ${m[2]} schlagen.`],
  [new RegExp(`^Der Zug gewinnt ${OBJ}`), (m) => `Der Zug gewinnt ${m[1]}.`],
  [new RegExp(`^Der Zug droht, ${OBJ} .*zu schlagen`), (m) => `Der Zug droht, ${m[1]} zu schlagen.`],
  [new RegExp(`^Der Zug bringt ${OBJ} aus der Gefahr`), (m) => `Der Zug bringt ${m[1]} aus der Gefahr.`],
  [new RegExp(`^Der Zug schützt ${OBJ}`), (m) => `Der Zug schützt ${m[1]}.`],
  [/ ist mehr wert als /, 'Die Figur ist mehr wert als die, die sie schlägt.'],
  [/ ist eine Gabel: /, 'Das ist eine Gabel: Mehrere Figuren sind zugleich angegriffen.'],
  [/ ist eine Fesselung: /, 'Das ist eine Fesselung: Die Figur kann nicht weg, ohne die dahinter preiszugeben.'],
  [/ ist ein Spieß: /, 'Das ist ein Spieß: Die vordere Figur muss weichen, und dahinter steht die nächste.'],
  [/ macht den Weg frei: /, 'Der Zug macht den Weg frei für einen zweiten Angriff.'],
  [/^Hier gab es Matt in (einem Zug|\d+ Zügen)/, (m) => `Hier gab es Matt in ${turns(m[1]!)}.`],
  [/^Danach kann der Gegner in (einem Zug|\d+ Zügen) mattsetzen/, (m) => `Danach kann der Gegner in ${turns(m[1]!)} mattsetzen.`],
  [/^Danach kann ich dich in (einem Zug|\d+ Zügen) mattsetzen/, (m) => `Danach kann ich dich in ${turns(m[1]!)} mattsetzen.`],
  [/^Danach kannst du in .* mattsetzen/, 'Danach kannst du mattsetzen.'],
  [/^Vorher auf .. stand (er|sie) sicher/, (m) => `Vorher stand ${m[1]} sicher.`],
  [/ ist kein sicheres Feld/, 'Das neue Feld ist auch nicht sicher.'],
  [/^Vorher hat .* gedeckt/, 'Vorher war die Figur gedeckt.'],
  [/^Du konntest .* gewinnen/, 'Da hast du eine Chance verpasst.'],
  [/^(?:Danach|Kurz darauf) (verlierst du|verliert der Gegner) /, (m) => `Danach ${m[1]} Material.`],
  [/^Mit dem besseren Zug (hättest du|hätte der Gegner)/, (m) => `Mit dem besseren Zug ${m[1]} später mehr Material.`],
  [/^Damit setzt (du|der Gegner) in \d+ Zügen matt/, 'Das führt zum Matt, egal was die andere Seite spielt.'],
  [/^Hier wird getauscht/, 'Hier wird getauscht.'],
  [/^Als Nächstes droht Matt/, 'Als Nächstes droht Matt.'],
  [/^Deine Gewinnchance (fällt|fiel)/, 'Deine Gewinnchance ist dadurch gesunken.'],
  [/^(?:Vorher (?:standest du|stand es) .*(?:besser|schlechter|gleich)|Du stehst danach etwas (?:besser|schlechter) als vorher)\.$/, (m) => {
    const rank = (t: string) => ['klar schlechter', 'etwas schlechter', 'gleich', 'etwas besser', 'klar besser'].findIndex((w) => t.includes(w))
    const [a, b] = m[0].startsWith('Du') ? ['gleich', m[0]] : m[0].split(', jetzt ')
    return `Deine Gewinnchance ist dadurch ${rank(b!) > rank(a!) ? 'gestiegen' : 'gesunken'}.`
  }],
  // Kleinere Gründe (`quiet.ts`) haben keine eigene Aufnahme
  [/^(?:Damit droht er|Kurz darauf droht der Gegner|Damit drohe ich|Kurz darauf drohe ich) Matt/, 'Als Nächstes droht Matt.'],
  [/^(?:Das greift dein.* muss (?:gleich (?:wieder )?ziehen|dort (?:wieder )?weg)|Kurz darauf muss dein König ziehen|Nach dem Tausch auf .. stehen zwei deiner Bauern|Auf .. erreicht der Springer höchstens|Wichtiger war es)/, 'Deine Gewinnchance ist dadurch gesunken.'],
  [/^Deine Gewinnchance steigt/, 'Deine Gewinnchance ist dadurch gestiegen.'],
  [/^Du standest zwischendurch schon klar besser/, 'Du standest zwischendurch schon klar besser.'],
  [/^Du lagst zwischendurch schon deutlich hinten/, 'Du lagst zwischendurch schon deutlich hinten und hast es noch gedreht.'],
  [/^Gekippt ist die Partie/, 'Hier ist die Partie gekippt.'],
  [/^Dein teuerster Zug kam/, 'Das war dein teuerster Zug.'],
  [/^Zug \d+: Finde einen besseren Zug/, 'Finde einen besseren Zug.'],
  [/^\d+ Stellen sehen wir uns/, 'Ein paar Stellen sehen wir uns genauer an.'],
  [/^Du hast alle \d+ besseren Züge/, 'Du hast alle besseren Züge selbst gefunden.'],
  [/^Du hast \d+ von \d+ besseren Zügen/, 'Einige bessere Züge hast du selbst gefunden.'],
  [/^Der rote Pfeil zeigt deinen Zug aus der Partie/, 'Der rote Pfeil zeigt deinen Zug aus der Partie.'],
]
const known = new Set(FACTS)

/** Gesprochene Form eines fachlichen Satzes, ohne Feldnamen und Zahlen. null = dafür gibt es keine Aufnahme. */
export function spokenForm(sentence: string): string | null {
  const t = sentence.trim()
  if (known.has(t)) return t
  for (const [re, to] of RULES) {
    const m = t.match(re)
    if (!m) continue
    const out = typeof to === 'string' ? to : to(m)
    return known.has(out) ? out : null
  }
  return null
}

export const linesOf = (id: CoachId) => SAY_KEYS.flatMap((k) => coachById(id).lines[k])
/** Alles, was dieser Coach als Aufnahme braucht */
export const recordingList = (id: CoachId) => [...new Set([...linesOf(id), ...FACTS, ...Object.values(VARIANTS).flat()])]

const own = new Map(COACHES.map((c) => [c.id, new Set(linesOf(c.id))]))
/** Zerlegt einen Text (eine Zeile je Absatz) in die Aufnahmen, die nacheinander laufen sollen. */
export function speechOf(id: CoachId, text: string): string[] {
  const out = text.split('\n').flatMap((raw) => {
    const line = raw.trim()
    if (own.get(id)!.has(line) || known.has(line)) return [line]
    return line.split(/(?<=[.!?])\s+(?=[A-ZÄÖÜ„])/).map(spokenForm).filter((x) => x !== null)
  })
  return [...new Set(out)]
}

/** Lässt weg, was gerade erst gesagt wurde, aber nie alles. */
export function withoutRepeats(parts: string[], recent: string[]): string[] {
  const left = parts.filter((x) => !recent.includes(x))
  return left.length ? left : parts.slice(0, 1)
}
const recent: string[] = []
/** Steht alles, was gerade gesprochen wird, auch im neuen Text? Dann kam nur etwas dazu. */
export const extendsSpeech = (said: string[], now: string[]) => said.length > 0 && said.every((x) => now.includes(x))

// ---- Abspielen ----
interface Pack { file: string; clips: Record<string, [number, number]> }
type Index = Partial<Record<CoachId, Pack>>
let index: Promise<Index> | null = null
const loadIndex = () => (index ??= import('../data/stimmen.json').then((m) => m.default as unknown as Index))
const packs = new Map<string, Promise<ArrayBuffer>>()

function loadPack(file: string): Promise<ArrayBuffer> {
  let p = packs.get(file)
  if (!p) {
    p = fetch(`${import.meta.env.BASE_URL}stimmen/${file}`).then((r) => {
      if (!r.ok) throw new Error(`Stimme nicht geladen (${r.status})`)
      return r.arrayBuffer()
    })
    p.catch(() => packs.delete(file)) // beim nächsten Mal neu versuchen
    packs.set(file, p)
  }
  return p
}
/** Lädt die Stimme vor. Der Service Worker behält sie, danach läuft sie auch ohne Internet. */
export const prepareVoice = async (id: CoachId): Promise<boolean> => {
  const p = (await loadIndex())[id]
  if (!p) return false
  return loadPack(p.file).then(() => true, () => false)
}
export const hasVoice = async (id: CoachId) => !!(await loadIndex())[id]

let ctx: AudioContext | null = null
/**
 * Browser geben den Ton erst nach dem ersten Antippen der Seite frei. Dieses Antippen darf überall sein:
 * Was der Coach bis dahin sagen wollte, holt er dann nach, falls es noch auf dem Bildschirm steht.
 */
const PATIENCE = 45_000
function unlocked(c: AudioContext): Promise<unknown> {
  if (c.state === 'running') return Promise.resolve()
  return new Promise<void>((done) => {
    const events = ['pointerup', 'touchend', 'click', 'keydown'] as const
    const tap = () => void c.resume().catch(() => {})
    const check = () => { if (c.state === 'running') end() }
    const end = () => {
      events.forEach((e) => removeEventListener(e, tap, true))
      c.removeEventListener('statechange', check)
      clearTimeout(t)
      done()
    }
    const t = setTimeout(end, PATIENCE)
    events.forEach((e) => addEventListener(e, tap, true))
    c.addEventListener('statechange', check)
    tap() // reicht, wenn gerade getippt wurde
  })
}
let run = 0
let current: AudioBufferSourceNode | null = null
/** Was der Coach gerade von selbst spricht. Kommt auf dem Bildschirm etwas dazu, hängt er es an, statt sich zu unterbrechen. */
let live: { id: CoachId; said: string[]; queue: string[] } | null = null
export const hush = () => {
  run++
  live = null
  try { current?.stop() } catch { /* lief schon nicht mehr */ }
  current = null
}

/**
 * Spielt die Aufnahmen zu diesem Text nacheinander ab. Gibt zurück, wie viele es waren.
 * `auto`: Der Coach spricht von selbst. Dann wiederholt er nichts, was er eben erst gesagt hat.
 */
export async function speak(id: CoachId, text: string, onStart?: () => void, auto = false): Promise<number> {
  const all = speechOf(id, text)
  if (auto && live?.id === id && extendsSpeech(live.said, all)) {
    const more = all.filter((x) => !live!.said.includes(x))
    live.said.push(...more)
    live.queue.push(...more)
    return more.length
  }
  hush()
  const me = run
  const parts = auto && all.length ? withoutRepeats(all, recent) : all
  if (!parts.length || typeof AudioContext === 'undefined') return 0
  ctx ??= new AudioContext()
  const wake = unlocked(ctx) // sofort, noch im Antippen selbst
  const pack = (await loadIndex())[id]
  if (!pack) return 0
  let n = 0
  try {
    const data = await loadPack(pack.file)
    await wake
    if (me !== run || ctx.state !== 'running') return 0
    const queue = [...parts]
    if (auto) live = { id, said: [...all], queue }
    for (let part = queue.shift(); part; part = queue.shift()) {
      const other = VARIANTS[part]
      const at = pack.clips[other ? fresh(id, [part, ...other]) : part] ?? pack.clips[part]
      if (!at) continue
      const buf = await ctx.decodeAudioData(data.slice(at[0], at[0] + at[1]))
      if (me !== run) return n
      if (!n++) onStart?.()
      if (recent.push(part) > 5) recent.shift()
      await new Promise<void>((done) => {
        const src = ctx!.createBufferSource()
        src.buffer = buf
        src.connect(ctx!.destination)
        src.onended = () => setTimeout(done, 120)
        current = src
        src.start()
      })
      if (me !== run) return n
    }
  } catch { /* ohne Internet und noch nicht geladen: Text steht ja da */ }
  if (me === run) live = null
  return n
}
