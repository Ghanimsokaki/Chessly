import type { Color } from 'chess.js'

/** Everything the browser and the game server say to each other. */
export interface OnlineGame {
  id: string
  tc: string
  status: 'waiting' | 'playing' | 'over'
  moves: string[]
  players: Record<Color, { name: string; online: boolean } | null>
  /** Milliseconds left for each side when this message was sent. Null for untimed games. */
  clock: Record<Color, number> | null
  /** Side whose clock is running, if any. */
  running: Color | null
  result: '1-0' | '0-1' | '1/2-1/2' | '*' | null
  reason: string | null
  drawOffer: Color | null
  rematch: Color[]
  next: string | null
  you: Color | null
}

export type ClientMessage =
  | { t: 'hello'; token: string; name: string }
  | { t: 'seek'; tc: string }
  | { t: 'unseek' }
  | { t: 'create'; tc: string; color: Color | 'random' }
  | { t: 'join'; id: string; seal?: string }
  | { t: 'leave' }
  | { t: 'move'; uci: string; ply: number }
  | { t: 'resign' | 'draw' | 'nodraw' | 'rematch' | 'ping' }

export type ServerMessage =
  | { t: 'lobby'; online: number; seeks: string[] }
  | { t: 'game'; game: OnlineGame; seal: string }
  | { t: 'open'; id: string }
  | { t: 'missing'; id: string }
  | { t: 'error'; text: string }
  | { t: 'pong' }
