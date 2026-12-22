// @ts-check
import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import { Chess } from 'chess.js'
import { outcome } from './rules.js'

/**
 * Online games, independent of any socket library so it can be tested directly.
 *
 * Games live in memory. Every update also carries a `seal`: the full game state signed with the
 * server's secret. If this process is recycled (normal on serverless hosts), a reconnecting player
 * hands the seal back and the game resumes where it was. Players cannot alter a seal.
 *
 * @typedef {'w' | 'b'} Color
 * @typedef {import('../src/protocol.d.ts').ServerMessage} ServerMessage
 * @typedef {{ id: string, tc: string, status: 'waiting' | 'playing' | 'over', moves: string[],
 *   players: Record<Color, { key: string, name: string } | null>, clock: Record<Color, number> | null,
 *   turnAt: number, result: '1-0' | '0-1' | '1/2-1/2' | '*' | null, reason: string | null,
 *   drawOffer: Color | null, rematch: Color[], next: string | null }} State
 * @typedef {{ s: State, chess: Chess, conns: Set<Conn>, timer?: NodeJS.Timeout, gone: Partial<Record<Color, number>>, touched: number }} Game
 * @typedef {{ send: (m: ServerMessage) => void, key: string, name: string, game: Game | null, budget: number, budgetAt: number }} Conn
 */

const FIRST_MOVE_MS = 60_000
const ABANDON_MS = 60_000
const IDLE_MS = 24 * 3600_000
const MAX_GAMES = 5000

/** @param {Color} c @returns {Color} */
const other = c => (c === 'w' ? 'b' : 'w')
/** @param {Color} c */
const wins = c => (c === 'w' ? '1-0' : '0-1')
const newId = () => randomBytes(6).toString('base64url')

/** @param {unknown} tc @returns {{ base: number, inc: number } | null | undefined} null = untimed, undefined = invalid */
export function parseTc(tc) {
  if (tc === 'none') return null
  const m = typeof tc === 'string' && /^(\d{1,2})\+(\d{1,2})$/.exec(tc)
  if (!m || Number(m[1]) < 1 || Number(m[1]) > 60 || Number(m[2]) > 60) return undefined
  return { base: Number(m[1]) * 60_000, inc: Number(m[2]) * 1000 }
}

/** @param {unknown} name */
export const cleanName = name =>
  String(name ?? '').replace(/[^\p{L}\p{N} _.'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 20) || 'Guest'

/** @param {{ secret: string, now?: () => number }} opts */
export function createHub({ secret, now = Date.now }) {
  /** @type {Map<string, Game>} */ const games = new Map()
  /** @type {Map<string, Conn>} */ const seeks = new Map()
  /** @type {Set<Conn>} */ const conns = new Set()

  /** @param {string} body */
  const sign = body => createHmac('sha256', secret).update(body).digest('base64url')
  /** @param {State} s */
  const seal = s => {
    const body = Buffer.from(JSON.stringify(s)).toString('base64url')
    return `${body}.${sign(body)}`
  }
  /** @param {unknown} text @param {string} id @returns {State | null} */
  const unseal = (text, id) => {
    if (typeof text !== 'string') return null
    const [body, mac] = text.split('.')
    if (!mac) return null
    const a = Buffer.from(mac), b = Buffer.from(sign(body))
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
    const s = JSON.parse(Buffer.from(body, 'base64url').toString())
    return s.id === id ? s : null
  }

  const lobby = () => {
    /** @type {ServerMessage} */
    const msg = { t: 'lobby', online: new Set([...conns].map(c => c.key)).size, seeks: [...seeks.keys()] }
    for (const c of conns) if (!c.game) c.send(msg)
  }

  /** @param {Game} g @param {Conn} c @returns {Color | null} */
  const seat = (g, c) => (g.s.players.w?.key === c.key ? 'w' : g.s.players.b?.key === c.key ? 'b' : null)
  /** @param {Game} g @param {Color} color */
  const present = (g, color) => [...g.conns].some(c => c.key === g.s.players[color]?.key)
  /** Clocks start once both sides have moved. @param {Game} g */
  const running = g => (g.s.status === 'playing' && g.s.clock && g.s.moves.length >= 2 ? g.chess.turn() : null)
  /** @param {Game} g @param {Color} color */
  const timeLeft = (g, color) =>
    Math.max(0, (g.s.clock?.[color] ?? 0) - (running(g) === color ? now() - g.s.turnAt : 0))

  /** @param {Game} g */
  const broadcast = g => {
    g.touched = now()
    const { s } = g
    const sealed = seal(s)
    /** @param {Color} c */
    const pub = c => s.players[c] && { name: s.players[c].name, online: present(g, c) }
    for (const c of g.conns) {
      c.send({
        t: 'game', seal: sealed,
        game: {
          id: s.id, tc: s.tc, status: s.status, moves: s.moves, result: s.result, reason: s.reason,
          drawOffer: s.drawOffer, rematch: s.rematch, next: s.next, running: running(g),
          players: { w: pub('w'), b: pub('b') },
          clock: s.clock && { w: timeLeft(g, 'w'), b: timeLeft(g, 'b') },
          you: seat(g, c),
        },
      })
    }
  }

  /** @param {Game} g @param {NonNullable<State['result']>} result @param {string} reason */
  const finish = (g, result, reason) => {
    if (g.s.status === 'over') return
    if (g.s.clock) g.s.clock = { w: timeLeft(g, 'w'), b: timeLeft(g, 'b') }
    Object.assign(g.s, { status: 'over', result, reason, drawOffer: null })
    clearTimeout(g.timer)
    broadcast(g)
  }

  /** Ends the game if a deadline has passed, otherwise sets a timer for the next one. @param {Game} g */
  const arm = g => {
    clearTimeout(g.timer)
    if (g.s.status !== 'playing' || !g.s.clock) return
    const turn = g.chess.turn()
    /** @type {{ at: number, end: () => void }[]} */
    const deadlines = []
    const clockSide = running(g)
    if (clockSide) {
      deadlines.push({
        at: g.s.turnAt + g.s.clock[clockSide],
        end: () => canMate(g.chess, other(clockSide)) ? finish(g, wins(other(clockSide)), 'on time') : finish(g, '1/2-1/2', 'time ran out, but the opponent cannot checkmate'),
      })
      for (const c of /** @type {Color[]} */ (['w', 'b'])) {
        const since = g.gone[c]
        if (since !== undefined) deadlines.push({ at: since + ABANDON_MS, end: () => finish(g, wins(other(c)), 'opponent left the game') })
      }
    } else {
      deadlines.push({ at: g.s.turnAt + FIRST_MOVE_MS, end: () => finish(g, '*', `${turn === 'w' ? 'White' : 'Black'} did not make a first move`) })
    }
    const due = deadlines.sort((a, b) => a.at - b.at)[0]
    if (due.at <= now()) return due.end()
    g.timer = setTimeout(() => arm(g), due.at - now() + 5)
    g.timer.unref?.()
  }

  /** @param {State} s @returns {Game} */
  const track = s => {
    const chess = new Chess()
    for (const m of s.moves) chess.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] })
    /** @type {Game} */
    const g = { s, chess, conns: new Set(), gone: {}, touched: now() }
    games.set(s.id, g)
    return g
  }

  /** @param {string} tc @param {State['players']} players @returns {Game} */
  const start = (tc, players) => {
    const t = parseTc(tc)
    return track({
      id: newId(), tc, players, moves: [], status: players.w && players.b ? 'playing' : 'waiting',
      clock: t ? { w: t.base, b: t.base } : null, turnAt: now(),
      result: null, reason: null, drawOffer: null, rematch: [], next: null,
    })
  }

  /** @param {Conn} c */
  const leave = c => {
    const g = c.game
    if (!g) return
    c.game = null
    g.conns.delete(c)
    const color = seat(g, c)
    if (color && !present(g, color)) {
      g.gone[color] = now()
      arm(g)
      broadcast(g)
    }
  }

  /** @param {Conn} c @param {Game} g */
  const enter = (c, g) => {
    if (c.game !== g) leave(c)
    c.game = g
    g.conns.add(c)
    const { players } = g.s
    if (g.s.status === 'waiting' && !seat(g, c)) {
      players[players.w ? 'b' : 'w'] = { key: c.key, name: c.name }
      g.s.status = 'playing'
      g.s.turnAt = now()
    }
    const color = seat(g, c)
    if (color) delete g.gone[color]
    arm(g)
    broadcast(g)
  }

  /** @param {Conn} c */
  const unseek = c => {
    for (const [tc, s] of seeks) if (s === c) seeks.delete(tc)
  }

  /** @param {Conn} c @param {any} m */
  const handle = (c, m) => {
    if (m.t === 'ping') return c.send({ t: 'pong' })
    if (m.t === 'hello') {
      if (typeof m.token !== 'string' || m.token.length < 16 || m.token.length > 100) return c.send({ t: 'error', text: 'Could not identify this browser.' })
      if (c.key) return
      c.key = createHash('sha256').update(m.token).digest('base64url')
      c.name = cleanName(m.name)
      conns.add(c)
      return lobby()
    }
    if (!c.key) return

    if (m.t === 'seek' || m.t === 'create') {
      if (parseTc(m.tc) === undefined) return c.send({ t: 'error', text: 'That time control is not available.' })
      if (games.size >= MAX_GAMES) return c.send({ t: 'error', text: 'The server is full right now. Try again in a few minutes.' })
    }
    if (m.t === 'seek') {
      unseek(c)
      const rival = seeks.get(m.tc)
      if (rival && rival.key !== c.key) {
        seeks.delete(m.tc)
        const [w, b] = Math.random() < 0.5 ? [c, rival] : [rival, c]
        const g = start(m.tc, { w: { key: w.key, name: w.name }, b: { key: b.key, name: b.name } })
        c.send({ t: 'open', id: g.s.id })
        rival.send({ t: 'open', id: g.s.id })
      } else seeks.set(m.tc, c)
      return lobby()
    }
    if (m.t === 'unseek') { unseek(c); return lobby() }
    if (m.t === 'create') {
      const color = m.color === 'w' || m.color === 'b' ? m.color : Math.random() < 0.5 ? 'w' : 'b'
      const me = { key: c.key, name: c.name }
      const g = start(m.tc, { w: color === 'w' ? me : null, b: color === 'b' ? me : null })
      return c.send({ t: 'open', id: g.s.id })
    }
    if (m.t === 'join') {
      const id = String(m.id)
      let g = games.get(id)
      const saved = unseal(m.seal, id)
      // A newer seal wins: another player may have restored this game from an older one.
      if (saved && (!g || saved.moves.length > g.s.moves.length || (saved.moves.length === g.s.moves.length && rank(saved) > rank(g.s)))) {
        const old = g
        clearTimeout(old?.timer)
        g = track(saved)
        for (const o of old?.conns ?? []) { o.game = g; g.conns.add(o) }
        for (const side of /** @type {Color[]} */ (['w', 'b'])) if (!present(g, side)) g.gone[side] = now()
      }
      if (!g) return c.send({ t: 'missing', id })
      unseek(c)
      return enter(c, g)
    }
    if (m.t === 'leave') { leave(c); return lobby() }

    const g = c.game
    const me = g && seat(g, c)
    if (!g || !me) return
    const { s } = g

    if (m.t === 'rematch' && s.status === 'over' && !s.next) {
      if (!s.rematch.includes(me)) s.rematch.push(me)
      if (s.rematch.length === 2) s.next = start(s.tc, { w: s.players.b, b: s.players.w }).s.id
      return broadcast(g)
    }
    if (s.status !== 'playing') return
    arm(g) // settles an expired clock before anything else counts
    if (/** @type {string} */ (s.status) === 'over') return

    if (m.t === 'move') {
      if (g.chess.turn() !== me || m.ply !== s.moves.length || typeof m.uci !== 'string') return broadcast(g)
      const left = timeLeft(g, me)
      const timed = running(g)
      try {
        const mv = g.chess.move({ from: m.uci.slice(0, 2), to: m.uci.slice(2, 4), promotion: m.uci[4] })
        s.moves.push(mv.from + mv.to + (mv.promotion ?? ''))
      } catch { return broadcast(g) }
      if (s.clock && timed) s.clock[me] = left + (parseTc(s.tc)?.inc ?? 0)
      s.turnAt = now()
      if (s.drawOffer === other(me)) s.drawOffer = null
      const over = outcome(g.chess)
      if (over) return finish(g, over.result, over.reason)
      arm(g)
      return broadcast(g)
    }
    if (m.t === 'resign') {
      return s.moves.length < 2 ? finish(g, '*', 'the game was called off') : finish(g, wins(other(me)), 'by resignation')
    }
    if (m.t === 'draw') {
      if (s.drawOffer === other(me)) return finish(g, '1/2-1/2', 'by agreement')
      s.drawOffer = me
      return broadcast(g)
    }
    if (m.t === 'nodraw' && s.drawOffer === other(me)) { s.drawOffer = null; return broadcast(g) }
  }

  const sweep = setInterval(() => {
    for (const [id, g] of games) if (!g.conns.size && now() - g.touched > IDLE_MS) { clearTimeout(g.timer); games.delete(id) }
  }, 600_000)
  sweep.unref()

  return {
    /** @param {(m: ServerMessage) => void} send */
    connect(send) {
      /** @type {Conn} */
      const c = { send, key: '', name: 'Guest', game: null, budget: 40, budgetAt: now() }
      return {
        /** @param {string} raw @returns {boolean} false when the client should be dropped */
        message(raw) {
          c.budget = Math.min(40, c.budget + (now() - c.budgetAt) / 100)
          c.budgetAt = now()
          if (--c.budget < 0) return false
          try {
            const m = JSON.parse(raw)
            if (m && typeof m === 'object') handle(c, m)
          } catch { /* malformed input is ignored */ }
          return true
        },
        close() {
          unseek(c)
          conns.delete(c)
          leave(c)
          lobby()
        },
      }
    },
    /** Drops all games, as a process restart would. Used by tests. */
    forget() {
      for (const g of games.values()) clearTimeout(g.timer)
      games.clear()
    },
  }
}

/** How far along a state is when two copies have the same number of moves. @param {State} s */
const rank = s => ({ waiting: 0, playing: 1, over: 2 })[s.status] + (s.next ? 1 : 0)

/** @param {Chess} chess @param {Color} color */
function canMate(chess, color) {
  const army = chess.board().flat().filter(p => p && p.color === color && p.type !== 'k')
  return army.length > 1 || army.some(p => p && !'nb'.includes(p.type))
}
