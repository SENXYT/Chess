/** Dünne UCI-Schicht um Stockfish mit Warteschlange. Läuft im Browser (Worker) und in den Prüfskripten (Node). */

export interface EngineIO {
  post(line: string): void
  onLine(cb: (line: string) => void): void
  onError?(cb: (e: unknown) => void): void
  terminate(): void
}

export interface EngineLine {
  /** Bewertung aus Sicht der Seite am Zug */
  cp: number | null
  mate: number | null
  depth: number
  pv: string[]
}

export interface EngineResult {
  best: string | null
  lines: EngineLine[]
}

export interface Job {
  fen: string
  nodes?: number
  depth?: number
  movetime?: number
  multipv?: number
  /** Begrenzung der Spielstärke über UCI_Elo */
  elo?: number
  searchmoves?: string[]
  /** Hintergrundaufträge werden für Spiel und Training unterbrochen und danach neu gestartet. */
  background?: boolean
  signal?: AbortSignal
}

interface Pending {
  job: Job
  resolve: (r: EngineResult) => void
  reject: (e: unknown) => void
  /** Zwischenergebnisse je Suchtiefe */
  depths: Map<number, EngineLine[]>
  requeue: boolean
  aborted: boolean
}

export class AbortedError extends Error {
  constructor() {
    super('Abgebrochen')
    this.name = 'AbortError'
  }
}

/** Stockfish selbst startet nicht, zum Beispiel weil die Datei ohne Internet fehlt. Dann hilft es nicht, mit dem nächsten Auftrag weiterzumachen. */
export class EngineDown extends Error {}
/** So lange darf der Start dauern. Fehlt die Rechen-Datei, meldet sich der Worker nie. */
export const START_WAIT = 45_000

export function parseInfo(line: string): (EngineLine & { index: number }) | null {
  if (!line.startsWith('info ') || !line.includes(' score ') || !line.includes(' pv ')) return null
  if (/ (lowerbound|upperbound) /.test(line)) return null
  const score = / score (cp|mate) (-?\d+)/.exec(line)
  if (!score) return null
  const v = Number(score[2])
  return {
    cp: score[1] === 'cp' ? v : null,
    mate: score[1] === 'mate' ? v : null,
    depth: Number(/ depth (\d+)/.exec(line)?.[1] ?? 0),
    index: Number(/ multipv (\d+)/.exec(line)?.[1] ?? 1) - 1,
    pv: line.slice(line.indexOf(' pv ') + 4).trim().split(/\s+/),
  }
}

/**
 * Tiefste Suchtiefe, die für alle Varianten fertig wurde. Bricht die Suche mittendrin ab, wären sonst Varianten
 * verschiedener Tiefen gemischt und derselbe Zug käme doppelt vor.
 */
export function finalLines(depths: Map<number, EngineLine[]>): EngineLine[] {
  const all = [...depths.entries()].sort((a, b) => b[0] - a[0]).map(([, l]) => l.filter(Boolean))
  const full = Math.max(0, ...all.map((l) => l.length))
  return all.find((l) => l.length === full) ?? []
}

export class UciEngine {
  private io: EngineIO | null = null
  private ready: Promise<void> | null = null
  private queue: Pending[] = []
  private current: Pending | null = null
  private options = new Map<string, string>()

  constructor(private readonly create: () => EngineIO) {}

  private start(): Promise<void> {
    if (this.ready) return this.ready
    this.options.clear()
    const io = this.create()
    this.io = io
    this.ready = new Promise<void>((resolve, reject) => {
      let up = false
      const fail = (e: unknown) => {
        clearTimeout(slow)
        if (this.io !== io) return
        const why = up ? e : new EngineDown('Stockfish konnte nicht starten')
        reject(why)
        this.crash(why)
      }
      const slow = setTimeout(() => fail(null), START_WAIT)
      io.onLine((line) => {
        if (this.io !== io) return
        if (line === 'uciok') io.post('isready')
        else if (line === 'readyok' && !up) {
          up = true
          clearTimeout(slow)
          resolve()
        } else this.handle(line)
      })
      io.onError?.(fail)
      io.post('uci')
    })
    return this.ready
  }

  private crash(e: unknown) {
    const cur = this.current
    this.current = null
    this.ready = null
    try {
      this.io?.terminate()
    } catch {
      /* schon beendet */
    }
    this.io = null
    cur?.reject(e)
    const rest = this.queue
    this.queue = []
    rest.forEach((p) => p.reject(e))
  }

  analyse(job: Job): Promise<EngineResult> {
    return new Promise((resolve, reject) => {
      if (job.signal?.aborted) return reject(new AbortedError())
      const p: Pending = { job, resolve, reject, depths: new Map(), requeue: false, aborted: false }
      job.signal?.addEventListener('abort', () => this.abort(p), { once: true })
      if (job.background) this.queue.push(p)
      else {
        const i = this.queue.findIndex((q) => q.job.background)
        if (i < 0) this.queue.push(p)
        else this.queue.splice(i, 0, p)
        if (this.current?.job.background && !this.current.requeue && !this.current.aborted) {
          this.current.requeue = true
          this.io?.post('stop')
        }
      }
      void this.next()
    })
  }

  private abort(p: Pending) {
    if (this.current === p) {
      p.aborted = true
      this.io?.post('stop')
    } else {
      this.queue = this.queue.filter((q) => q !== p)
    }
    p.reject(new AbortedError())
  }

  private setOption(name: string, value: string) {
    if (this.options.get(name) === value) return
    this.options.set(name, value)
    this.io!.post(`setoption name ${name} value ${value}`)
  }

  private async next(): Promise<void> {
    if (this.current || this.queue.length === 0) return
    const p = this.queue.shift()!
    this.current = p
    try {
      await this.start()
    } catch {
      return // crash() hat bereits alle Aufträge abgelehnt
    }
    if (p.requeue || p.aborted) {
      this.finish(null)
      return
    }
    const { job } = p
    p.depths = new Map()
    this.setOption('MultiPV', String(job.multipv ?? 1))
    this.setOption('UCI_LimitStrength', job.elo ? 'true' : 'false')
    if (job.elo) this.setOption('UCI_Elo', String(job.elo))
    this.io!.post(`position fen ${job.fen}`)
    const limits = [
      job.depth ? `depth ${job.depth}` : '',
      job.nodes ? `nodes ${job.nodes}` : '',
      job.movetime ? `movetime ${job.movetime}` : '',
      job.searchmoves ? `searchmoves ${job.searchmoves.join(' ')}` : '',
    ].filter(Boolean)
    this.io!.post(`go ${limits.length ? limits.join(' ') : 'depth 12'}`)
  }

  private handle(line: string) {
    if (!this.current) return
    if (line.startsWith('bestmove')) {
      const mv = line.split(/\s+/)[1]
      this.finish(mv && mv !== '(none)' ? mv : null)
      return
    }
    const info = parseInfo(line)
    if (info) {
      const { index, ...rest } = info
      const at = this.current.depths.get(rest.depth) ?? []
      at[index] = rest
      this.current.depths.set(rest.depth, at)
    }
  }

  private finish(best: string | null) {
    const p = this.current!
    this.current = null
    if (p.aborted) {
      /* bereits abgelehnt */
    } else if (p.requeue) {
      p.requeue = false
      const i = this.queue.findIndex((q) => q.job.background)
      if (i < 0) this.queue.push(p)
      else this.queue.splice(i, 0, p)
    } else p.resolve({ best, lines: finalLines(p.depths) })
    void this.next()
  }

  terminate() {
    this.crash(new AbortedError())
  }
}

export const ENGINE_FILE = 'stockfish-19-lite-single.js'

function browserIO(): EngineIO {
  const worker = new Worker(new URL(`engine/${ENGINE_FILE}`, document.baseURI))
  return {
    post: (l) => worker.postMessage(l),
    onLine: (cb) => {
      worker.onmessage = (ev: MessageEvent) => {
        if (typeof ev.data === 'string') ev.data.split('\n').forEach((l) => l && cb(l.trim()))
      }
    },
    onError: (cb) => {
      worker.onerror = (e) => cb(new Error(e.message || 'Stockfish konnte nicht gestartet werden'))
    },
    terminate: () => worker.terminate(),
  }
}

export const engine = new UciEngine(browserIO)
