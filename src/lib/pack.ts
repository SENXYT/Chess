/** Packt Text für das Konto. Alte, ungepackte Einträge bleiben lesbar. */
const MARK = 'z:'
const pipe = async (bytes: Uint8Array<ArrayBuffer>, s: CompressionStream | DecompressionStream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer())

export async function pack(text: string): Promise<string> {
  // Sehr kurze Texte werden gepackt nicht kleiner; sehr alte Browser können es nicht.
  if (text.length < 200 || typeof CompressionStream === 'undefined') return text
  const z = await pipe(new TextEncoder().encode(text), new CompressionStream('deflate-raw'))
  let bin = ''
  for (let i = 0; i < z.length; i += 8192) bin += String.fromCharCode(...z.subarray(i, i + 8192))
  const out = MARK + btoa(bin)
  return out.length < text.length ? out : text
}

export async function unpack(d: string): Promise<string> {
  if (!d.startsWith(MARK)) return d
  if (typeof DecompressionStream === 'undefined') throw new Error('Dein Browser ist zu alt für das Konto. Aktualisiere ihn bitte.')
  return new TextDecoder().decode(await pipe(Uint8Array.from(atob(d.slice(MARK.length)), (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')))
}
