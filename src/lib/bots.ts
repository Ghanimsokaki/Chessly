import { Chess } from 'chess.js'
import type { Analysis, Uci } from './uci.ts'

export interface Bot {
  id: string
  name: string
  rating: number
  piece: string
  about: string
  hello: string
  /** Weak bots score every legal move at low depth, then choose with noise. */
  noise?: { depth: number; sigma: number; random: number; captures?: number; checks?: number }
  /** Stronger bots let Stockfish limit itself. Its scale runs higher than ours: set from bot-vs-bot games. */
  elo?: number
  movetime?: number
}

export const BOTS: Bot[] = [
  { id: 'pip', name: 'Pip', rating: 250, piece: 'wp', about: 'Learned the rules this morning. Often moves whatever is closest.', hello: 'Hi! Do the horses really jump?', noise: { depth: 1, sigma: 320, random: 0.35 } },
  { id: 'nila', name: 'Nila', rating: 450, piece: 'bp', about: 'Takes anything within reach, even when it is a trap.', hello: 'If it can be captured, I am capturing it.', noise: { depth: 2, sigma: 230, random: 0.15, captures: 150 } },
  { id: 'otto', name: 'Otto', rating: 700, piece: 'wn', about: 'Knows the basics, but loses track of loose pieces.', hello: 'Good luck. I have been practising.', noise: { depth: 3, sigma: 150, random: 0.07 } },
  { id: 'marisol', name: 'Marisol', rating: 950, piece: 'bb', about: 'Loves a check. Will throw pieces at your king to get one.', hello: 'I hope your king is comfortable.', noise: { depth: 4, sigma: 95, random: 0.03, checks: 70, captures: 20 } },
  { id: 'bashir', name: 'Bashir', rating: 1200, piece: 'wb', about: 'A steady club player. Punishes blunders, misses deeper ideas.', hello: 'Let us have a clean game.', noise: { depth: 4, sigma: 80, random: 0.02 } },
  { id: 'ingrid', name: 'Ingrid', rating: 1500, piece: 'br', about: 'Patient and tidy. You will need a plan, not just a trick.', hello: 'Take your time. I will.', elo: 2000, movetime: 250 },
  { id: 'teo', name: 'Teo', rating: 1800, piece: 'wr', about: 'Tournament regular who sees most tactics before you do.', hello: 'I prepared for this one.', elo: 2350, movetime: 350 },
  { id: 'vesna', name: 'Vesna', rating: 2200, piece: 'bq', about: 'Master strength. Small mistakes turn into lost endgames.', hello: 'Show me something new.', elo: 2700, movetime: 500 },
  { id: 'stockfish', name: 'Stockfish', rating: 3000, piece: 'wk', about: 'The engine with nothing held back. Nobody beats it; see how long you last.', hello: 'Evaluating.', movetime: 900 },
]

const gaussian = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random())
const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')

export async function botMove(engine: Uci, bot: Bot, fen: string, signal?: AbortSignal): Promise<string> {
  const n = bot.noise
  if (!n) return (await engine.search(fen, { elo: bot.elo, movetime: bot.movetime, signal })).best

  const legal = new Chess(fen).moves({ verbose: true })
  if (Math.random() < n.random) return uciOf(legal[Math.floor(Math.random() * legal.length)])
  const { lines, best }: Analysis = await engine.search(fen, { depth: n.depth, multipv: legal.length, signal })
  let pick = best
  let top = -Infinity
  for (const line of lines) {
    const move = legal.find(m => uciOf(m) === line.pv[0])
    if (!move) continue
    let score = Math.max(-1500, Math.min(1500, line.cp)) + gaussian() * n.sigma
    if (move.captured) score += n.captures ?? 0
    if (/[+#]/.test(move.san)) score += n.checks ?? 0
    if (score > top) { top = score; pick = line.pv[0] }
  }
  return pick
}
