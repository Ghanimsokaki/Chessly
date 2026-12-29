// @ts-check
import { createServer } from 'node:http'
import { attachSockets } from '../server/sockets.js'

const server = createServer((_req, res) => {
  res.writeHead(426, { 'content-type': 'text/plain' }).end('This address only accepts WebSocket connections.')
})
attachSockets(server)

export default server
