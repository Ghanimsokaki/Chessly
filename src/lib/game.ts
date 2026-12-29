import { Chess, type Color, type Move } from 'chess.js'
import { outcome } from '../../server/rules.js'
import { parseUci } from './tactics.ts'

export interface Ply { move: Move; uci: string; fen: string }
export interface Replay { start: string; plies: Ply[]; chess: Chess; over: { result: string; reason: string } | null }

export function replay(start: string, moves: string[]): Replay {
  const chess = new Chess(start)
  const plies = moves.map(uci => { const move = chess.move(parseUci(uci)); return { move, uci, fen: chess.fen() } })
  return { start, plies, chess, over: outcome(chess) }
}
export const fenAt = (r: Replay, ply: number) => (ply === 0 ? r.start : r.plies[ply - 1].fen)

export function resultText(result: string, reason: string, you: Color | null): string {
  const tail = reason ? ` ${reason}` : ''
  if (result === '*') return `Game cancelled: ${reason}`
  if (result === '1/2-1/2') return /^(by|neither)/.test(reason) ? `Draw${reason.startsWith('neither') ? ':' : ''}${tail}` : `Draw: ${reason}`
  const winner: Color = result === '1-0' ? 'w' : 'b'
  if (reason === 'opponent left the game') return you ? (winner === you ? 'You won: your opponent left' : 'You lost: you left the game') : `${winner === 'w' ? 'White' : 'Black'} won: the opponent left`
  if (you) return (winner === you ? 'You won' : 'You lost') + tail
  return (winner === 'w' ? 'White won' : 'Black won') + tail
}
