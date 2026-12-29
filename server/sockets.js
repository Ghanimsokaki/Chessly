// @ts-check
import { randomBytes } from 'node:crypto'
import { WebSocketServer } from 'ws'
import { createHub } from './hub.js'

const hub = createHub({ secret: process.env.GAME_SECRET || randomBytes(32).toString('hex') })

/** Serves the game protocol on an HTTP server. @param {import('node:http').Server} server @param {string} [path] */
export function attachSockets(server, path) {
  const wss = new WebSocketServer({ server, path, maxPayload: 64 * 1024 })
  wss.on('connection', ws => {
    const conn = hub.connect(m => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(m)) })
    ws.on('message', data => { if (!conn.message(data.toString())) ws.close(1008, 'Too many messages') })
    ws.on('close', () => conn.close())
    ws.on('error', () => ws.terminate())
  })
}
