/**
 * Builds src/data/puzzles.json from engine self-play. A position qualifies when one side has just
 * blundered and exactly one reply punishes it, so every puzzle has a single verified solution.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { nodeEngine } from './node-engine.ts'
import { botMove, type Bot } from '../src/lib/bots.ts'
import { parseUci, swing, threatsFrom } from '../src/lib/tactics.ts'
import { winChance } from '../src/lib/coach.ts'
import type { Uci } from '../src/lib/uci.ts'

interface Puzzle { fen: string; last: string; line: string[]; theme: string; level: 1 | 2 | 3 }
const LIMIT = { 1: 50, 2: 45, 3: 35 }
const file = new URL('../src/data/puzzles.json', import.meta.url)
/** Delete the file first to start over; otherwise new puzzles top up the existing set. */
const found: Puzzle[] = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : []
const full = (l: 1 | 2 | 3) => found.filter(p => p.level === l).length >= LIMIT[l]
const player: Bot = { id: '', name: '', rating: 0, piece: '', about: '', hello: '', noise: { depth: 4, sigma: 60, random: 0.08 } }

async function solve(uci: Uci, fen: string): Promise<{ line: string[]; mate: boolean } | null> {
  const chess = new Chess(fen)
  const line: string[] = []
  let mating = false
  for (let i = 0; i < 4; i++) {
    const { lines } = await uci.search(chess.fen(), { depth: 16, multipv: 2 })
    const [a, b] = lines
    if (i === 0) mating = a.mate !== null && a.mate > 0
    const unique = !b || winChance(a.cp) - winChance(b.cp) > 20 || (mating && !(b.mate !== null && b.mate > 0)) || (mating && a.mate === 1)
    const good = mating ? a.mate !== null && a.mate > 0 && a.mate <= 4 : a.cp >= 200
    if (!unique || !good) { if (mating || i === 0) return null; line.pop(); break }
    chess.move(parseUci(a.pv[0])); line.push(a.pv[0])
    if (chess.isGameOver()) break
    const reply = (await uci.search(chess.fen(), { depth: 14 })).best
    chess.move(parseUci(reply)); line.push(reply)
    if (chess.isGameOver()) return null
  }
  if (line.length % 2 === 0) line.pop()
  if (mating !== new Chess(chess.fen()).isCheckmate()) return null
  return { line, mate: mating }
}

function classify(fen: string, line: string[], mate: boolean): Pick<Puzzle, 'theme' | 'level'> {
  const n = (line.length + 1) / 2
  const chess = new Chess(fen)
  let fork = false
  let quiet = false
  line.forEach((u, i) => {
    const m = chess.move(parseUci(u))
    if (i === 0) quiet = !m.captured && !chess.isCheck()
    if (i % 2 === 0 && threatsFrom(chess, m.to).length > 1) fork = true
  })
  const theme = mate ? `Mate in ${n}` : fork ? 'Fork' : 'Win material'
  const level = n === 1 && !quiet ? 1 : n === 1 || (n === 2 && !quiet) ? 2 : 3
  return { theme, level: level as 1 | 2 | 3 }
}

async function worker() {
  const { uci, quit } = nodeEngine()
  while (!(full(1) && full(2) && full(3))) {
    const game = new Chess()
    let prev = 0
    while (!game.isGameOver() && game.history().length < 120) {
      const fen = game.fen()
      const last = game.history({ verbose: true }).at(-1)
      const { lines } = await uci.search(fen, { depth: 8, multipv: 2 })
      const [a, b] = lines
      if (!a || a.cp < -1500 || prev > 1500) break // already decided: start a fresh game
      const mates = last && b && a.mate !== null && a.mate >= 1 && a.mate <= 4 && !(b.mate !== null && b.mate > 0)
      const punishes = last && b && a.cp >= 200 && winChance(a.cp) - winChance(prev) > 18 && winChance(a.cp) - winChance(b.cp) > 20
      if ((mates || punishes) && !(last.captured && a.pv[0].slice(2, 4) === last.to)) {
        const s = await solve(uci, fen)
        if (s && (s.mate || swing(fen, s.line) >= 2)) {
          const p = { fen, last: last.from + last.to, line: s.line, ...classify(fen, s.line, s.mate) }
          const common = p.theme === 'Win material' && found.filter(f => f.theme === p.theme && f.level === p.level).length >= 25
          if (!full(p.level) && !common && !found.some(f => f.fen === p.fen)) {
            found.push(p)
            console.log(found.length, p.level, p.theme)
            writeFileSync(file, '[\n' + [...found].sort((x, y) => x.level - y.level).map(x => '  ' + JSON.stringify(x)).join(',\n') + '\n]\n')
          }
        }
      }
      const move = await botMove(uci, player, fen)
      game.move(parseUci(move))
      prev = -(a?.cp ?? 0)
    }
  }
  quit()
}
await Promise.all(Array.from({ length: Number(process.env.WORKERS ?? 3) }, worker))
process.exit(0)
