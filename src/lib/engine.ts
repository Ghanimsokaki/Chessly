import { useSyncExternalStore } from 'react'
import { Uci, type Analysis } from './uci.ts'

let engine: Uci | null = null
let failed = false
const subs = new Set<() => void>()

export function getEngine(): Uci {
  if (!engine) {
    const worker = new Worker('/engine/stockfish-19-lite-single.js')
    worker.onerror = () => { failed = true; subs.forEach(f => f()) }
    engine = new Uci({
      post: l => worker.postMessage(l),
      listen: cb => { worker.onmessage = e => { for (const l of String(e.data).split('\n')) cb(l) } },
    })
  }
  return engine
}
export const useEngineFailed = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => failed)

const cache = new Map<string, Promise<Analysis>>()
/** Full-strength look at a position, remembered so the coach, hints and review never repeat work. */
export function analyse(fen: string): Promise<Analysis> {
  let hit = cache.get(fen)
  if (!hit) {
    hit = getEngine().search(fen, { depth: 12 })
    cache.set(fen, hit)
    if (cache.size > 500) cache.delete(cache.keys().next().value!)
  }
  return hit
}
