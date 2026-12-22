/** Minimal UCI client. Works over any line transport (Web Worker or child process). */
export interface Line { cp: number; mate: number | null; pv: string[] }
export interface Analysis { lines: Line[]; best: string }
export interface SearchOptions {
  depth?: number
  movetime?: number
  multipv?: number
  /** Cap playing strength (1320–3190). Omit for full strength. */
  elo?: number
  signal?: AbortSignal
}
export interface Transport { post(line: string): void; listen(cb: (line: string) => void): void }

/** Mate scores map onto the centipawn scale so lines can always be compared. */
export const MATE = 10000

export class Uci {
  private queue: Promise<unknown> = Promise.resolve()
  private onLine: (line: string) => void = () => {}
  private io: Transport

  constructor(io: Transport) {
    this.io = io
    io.listen(l => this.onLine(l))
    this.queue = this.until('uciok', () => io.post('uci'))
  }

  private until(token: string, start: () => void): Promise<string> {
    return new Promise(resolve => {
      this.onLine = l => { if (l.startsWith(token)) resolve(l) }
      start()
    })
  }

  /** Searches run one at a time, in order. Scores are from the side to move. */
  search(fen: string, opts: SearchOptions): Promise<Analysis> {
    const job = this.queue.then(() => this.run(fen, opts))
    this.queue = job.catch(() => {})
    return job
  }

  private async run(fen: string, o: SearchOptions): Promise<Analysis> {
    o.signal?.throwIfAborted()
    this.io.post(`setoption name MultiPV value ${o.multipv ?? 1}`)
    this.io.post(`setoption name UCI_LimitStrength value ${o.elo ? 'true' : 'false'}`)
    if (o.elo) this.io.post(`setoption name UCI_Elo value ${o.elo}`)
    await this.until('readyok', () => this.io.post('isready'))
    o.signal?.throwIfAborted()

    const lines: Line[] = []
    const stop = () => this.io.post('stop')
    o.signal?.addEventListener('abort', stop)
    const best = await new Promise<string>(resolve => {
      this.onLine = l => {
        if (l.startsWith('bestmove')) return resolve(l.split(' ')[1])
        const m = /multipv (\d+) .*score (cp|mate) (-?\d+)(?! \w*bound).* pv (.+)/.exec(l)
        if (!m) return
        const n = Number(m[3])
        const mate = m[2] === 'mate' ? n : null
        const cp = mate === null ? n : mate > 0 ? MATE - mate : -MATE - mate
        lines[Number(m[1]) - 1] = { cp, mate, pv: m[4].trim().split(' ') }
      }
      this.io.post(`position fen ${fen}`)
      this.io.post('go' + (o.depth ? ` depth ${o.depth}` : '') + (o.movetime ? ` movetime ${o.movetime}` : ''))
    })
    o.signal?.removeEventListener('abort', stop)
    o.signal?.throwIfAborted()
    return { lines: lines.filter(Boolean), best }
  }
}
