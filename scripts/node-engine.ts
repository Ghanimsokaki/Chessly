import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline'
import { fileURLToPath } from 'node:url'
import { Uci } from '../src/lib/uci.ts'

export function nodeEngine() {
  const path = fileURLToPath(new URL('../public/engine/stockfish-19-lite-single.js', import.meta.url))
  const child = spawn(process.execPath, [path], { stdio: ['pipe', 'pipe', 'ignore'] })
  const rl = createInterface({ input: child.stdout })
  const uci = new Uci({ post: l => child.stdin.write(l + '\n'), listen: cb => rl.on('line', cb) })
  return { uci, quit: () => child.kill() }
}
