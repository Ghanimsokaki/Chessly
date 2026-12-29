import { useSyncExternalStore } from 'react'
import type { Color } from 'chess.js'

/** A value kept in localStorage and shared between components. */
function stored<T>(key: string, initial: T) {
  let value = initial
  try { value = JSON.parse(localStorage.getItem('chessly.' + key) ?? 'null') ?? initial } catch { /* unreadable: start fresh */ }
  const subs = new Set<() => void>()
  const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
  return {
    get: () => value,
    set(next: T) {
      value = next
      try { localStorage.setItem('chessly.' + key, JSON.stringify(next)) } catch { /* storage full or blocked */ }
      subs.forEach(f => f())
    },
    use: () => useSyncExternalStore(sub, () => value),
  }
}

export interface LocalGame { bot: string | null; color: Color; fen: string; moves: string[]; coach: boolean; resigned?: boolean; id: string }
export interface SavedGame { id: string; date: number; white: string; black: string; result: string; reason: string; fen: string; moves: string[] }

export const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
export const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('')

export const playerName = stored('name', '')
export const sound = stored('sound', true)
export const current = stored<LocalGame | null>('current', null)
export const games = stored<SavedGame[]>('games', [])
export const lessonsDone = stored<string[]>('lessons', [])
export const puzzleStats = stored<{ solved: number[]; streak: number; best: number }>('puzzles', { solved: [], streak: 0, best: 0 })
export const beaten = stored<string[]>('beaten', [])
export const token = stored('token', '')
if (!token.get()) token.set(randomId())

export function saveGame(g: SavedGame) {
  if (!games.get().some(x => x.id === g.id)) games.set([g, ...games.get()].slice(0, 50))
}
export function startLocal(g: Omit<LocalGame, 'moves' | 'id'>) {
  current.set({ ...g, moves: [], id: randomId().slice(0, 12) })
}
