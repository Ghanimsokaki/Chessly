import { useSyncExternalStore } from 'react'
import type { Color } from 'chess.js'
import type { ClientMessage, OnlineGame, ServerMessage } from '../protocol'
import { playerName, token } from './store.ts'

interface State {
  link: 'connecting' | 'open' | 'down'
  lobby: { online: number; seeks: string[] }
  game: OnlineGame | null
  /** performance.now() when `game` arrived, so clocks can tick locally. */
  at: number
  missing: boolean
  error: string | null
  seeking: string | null
  open: string | null
}
let state: State = { link: 'connecting', lobby: { online: 0, seeks: [] }, game: null, at: 0, missing: false, error: null, seeking: null, open: null }
const subs = new Set<() => void>()
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach(f => f()) }

/** Signed copies of recent games. If the server restarts, handing one back restores the game. */
const SEALS = 'chessly.seals'
const seals = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(SEALS) ?? '{}') } catch { return {} } }
function keepSeal(id: string, seal: string) {
  const { [id]: _, ...rest } = seals()
  try { localStorage.setItem(SEALS, JSON.stringify(Object.fromEntries([...Object.entries(rest), [id, seal]].slice(-8)))) } catch { /* storage blocked */ }
}

let ws: WebSocket | null = null
let retry = 500
let timer: ReturnType<typeof setTimeout> | undefined
let beat: ReturnType<typeof setInterval> | undefined
let heard = 0
let joined: string | null = null
let users = 0
let missCount = 0

const send = (m: ClientMessage) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m)) }
const sendJoin = () => { if (joined) send({ t: 'join', id: joined, seal: seals()[joined] }) }

function connect() {
  clearTimeout(timer)
  const sock = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`)
  ws = sock
  sock.onopen = () => {
    retry = 500
    heard = Date.now()
    set({ link: 'open' })
    send({ t: 'hello', token: token.get(), name: playerName.get() || 'Guest' })
    sendJoin()
    if (state.seeking) send({ t: 'seek', tc: state.seeking })
    clearInterval(beat)
    beat = setInterval(() => { if (Date.now() - heard > 35_000) sock.close(); else send({ t: 'ping' }) }, 12_000)
  }
  sock.onmessage = e => { heard = Date.now(); receive(JSON.parse(e.data)) }
  sock.onclose = () => {
    if (ws !== sock) return
    clearInterval(beat)
    ws = null
    if (!users) return
    set({ link: 'down' })
    timer = setTimeout(connect, retry)
    retry = Math.min(retry * 2, 10_000)
  }
}
function reconnect() { const old = ws; ws = null; clearInterval(beat); old?.close(); connect() }

function receive(m: ServerMessage) {
  if (m.t === 'lobby') set({ lobby: { online: m.online, seeks: m.seeks } })
  if (m.t === 'error') set({ error: m.text, seeking: null })
  if (m.t === 'open') set({ open: m.id, seeking: null })
  if (m.t === 'game' && m.game.id === joined) {
    missCount = 0
    if (m.game.you) keepSeal(m.game.id, m.seal)
    set({ game: m.game, at: performance.now(), missing: false })
  }
  if (m.t === 'missing' && m.id === joined) {
    // The host may still be reconnecting after a restart, or be on another server instance.
    if (++missCount > 5) return set({ missing: true })
    setTimeout(() => { if (joined === m.id && users) reconnect() }, 700 * missCount)
  }
}

export const online = {
  /** Keeps a connection open while at least one page needs it. */
  attach() {
    if (++users === 1 && !ws) connect()
    return () => { setTimeout(() => { if (--users === 0) { clearTimeout(timer); clearInterval(beat); const s = ws; ws = null; s?.close(); set({ seeking: null, link: 'connecting' }) } }, 300) }
  },
  rename(name: string) { playerName.set(name); if (ws) reconnect() },
  seek(tc: string) { set({ seeking: tc, error: null }); send({ t: 'seek', tc }) },
  unseek() { set({ seeking: null }); send({ t: 'unseek' }) },
  create(tc: string, color: Color | 'random') { set({ error: null }); send({ t: 'create', tc, color }) },
  opened() { const id = state.open; set({ open: null }); return id },
  join(id: string) { joined = id; missCount = 0; set({ game: null, missing: false }); sendJoin() },
  leave() { joined = null; send({ t: 'leave' }); set({ game: null, missing: false }) },
  move(uci: string) {
    const g = state.game
    if (!g) return
    send({ t: 'move', uci, ply: g.moves.length })
    // Show the move at once; the server's reply confirms or corrects it.
    if (ws?.readyState === WebSocket.OPEN) set({ game: { ...g, moves: [...g.moves, uci], running: null } })
  },
  say(t: 'resign' | 'draw' | 'nodraw' | 'rematch') { send({ t }) },
}
export const useOnline = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => state)
