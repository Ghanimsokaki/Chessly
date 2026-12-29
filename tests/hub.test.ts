import assert from 'node:assert/strict'
import { afterEach, beforeEach, mock, test } from 'node:test'
import { cleanName, createHub, parseTc } from '../server/hub.js'

let hub: ReturnType<typeof createHub>
beforeEach(() => { mock.timers.enable({ apis: ['Date', 'setTimeout'], now: 1_000_000 }); hub = createHub({ secret: 's' }) })
afterEach(() => mock.timers.reset())

function client(name: string) {
  const inbox: any[] = []
  const conn = hub.connect(m => inbox.push(structuredClone(m)))
  const say = (m: object) => conn.message(JSON.stringify(m))
  say({ t: 'hello', token: name.padEnd(20, '-'), name })
  return {
    inbox, say, close: conn.close,
    last: (t: string) => inbox.findLast(m => m.t === t),
    get game() { return inbox.findLast(m => m.t === 'game')?.game },
    get seal() { return inbox.findLast(m => m.t === 'game')?.seal },
    move(uci: string) { say({ t: 'move', uci, ply: this.game.moves.length }) },
  }
}
function pair(tc = '5+3') {
  const w = client('ann'), b = client('ben')
  w.say({ t: 'create', tc, color: 'w' })
  const id = w.last('open').id
  w.say({ t: 'join', id }); b.say({ t: 'join', id })
  return { w, b, id }
}

test('quick match pairs two players on the same time control only', () => {
  const a = client('ann'), b = client('ben'), c = client('cat')
  a.say({ t: 'seek', tc: '5+0' }); b.say({ t: 'seek', tc: '10+0' })
  assert.equal(a.last('open'), undefined)
  c.say({ t: 'seek', tc: '5+0' })
  assert.equal(a.last('open').id, c.last('open').id)
  assert.equal(b.last('open'), undefined)
})

test('a player is never matched against themselves', () => {
  const a = client('ann'), a2 = client('ann')
  a.say({ t: 'seek', tc: '5+0' }); a2.say({ t: 'seek', tc: '5+0' })
  assert.equal(a2.last('open'), undefined)
})

test('plays to checkmate and rejects illegal and out-of-turn moves', () => {
  const { w, b } = pair()
  b.move('e7e5'); assert.deepEqual(w.game.moves, [])
  w.move('e2e5'); assert.deepEqual(w.game.moves, [])
  w.move('f2f3'); b.move('e7e5'); w.move('g2g4'); b.move('d8h4')
  assert.equal(w.game.result, '0-1'); assert.equal(w.game.reason, 'by checkmate')
})

test('spectators cannot act and never see player keys', () => {
  const { w, id } = pair()
  const s = client('spy'); s.say({ t: 'join', id })
  assert.equal(s.game.you, null)
  s.move('e2e4'); s.say({ t: 'resign' })
  assert.equal(w.game.status, 'playing'); assert.deepEqual(w.game.moves, [])
  assert.ok(!JSON.stringify(s.game).includes('key'))
})

test('clock starts after both sides move, adds increment, and flags', () => {
  const { w, b } = pair('5+3')
  mock.timers.tick(20_000); w.move('e2e4'); b.move('e7e5')
  assert.equal(w.game.clock.w, 300_000)
  mock.timers.tick(10_000); w.move('g1f3')
  assert.equal(w.game.clock.w, 293_000)
  mock.timers.tick(300_100)
  assert.equal(w.game.result, '1-0'); assert.equal(w.game.reason, 'on time')
})

test('no first move aborts; leaving a timed game forfeits it', () => {
  const one = pair(); mock.timers.tick(60_100)
  assert.equal(one.w.game.result, '*')
  const two = pair(); two.w.move('e2e4'); two.b.move('e7e5'); two.b.close()
  assert.equal(two.w.game.players.b.online, false)
  mock.timers.tick(60_100)
  assert.equal(two.w.game.reason, 'opponent left the game')
})

test('draw by agreement, resignation, and rematch with colours swapped', () => {
  const { w, b } = pair('none')
  w.say({ t: 'draw' }); w.say({ t: 'draw' }); assert.equal(w.game.status, 'playing')
  b.say({ t: 'draw' }); assert.equal(w.game.result, '1/2-1/2')
  w.say({ t: 'rematch' }); assert.equal(w.game.next, null)
  b.say({ t: 'rematch' }); const next = w.game.next
  w.say({ t: 'join', id: next }); assert.equal(w.game.you, 'b')
})

test('a game survives a server restart through its seal', () => {
  const { w, b, id } = pair()
  const old = w.seal
  w.move('e2e4'); b.move('e7e5')
  const seal = w.seal
  hub.forget()
  const w2 = client('ann'), b2 = client('ben')
  w2.say({ t: 'join', id }); assert.equal(w2.last('missing').id, id)
  w2.say({ t: 'join', id, seal: old }); assert.deepEqual(w2.game.moves, [])
  b2.say({ t: 'join', id, seal })
  assert.deepEqual(w2.game.moves, ['e2e4', 'e7e5'], 'the newer seal wins')
  w2.move('g1f3'); assert.equal(b2.game.moves.length, 3)
})

test('a tampered seal is refused', () => {
  const { w, id } = pair()
  const [body, mac] = w.seal.split('.')
  const s = JSON.parse(Buffer.from(body, 'base64url').toString()); s.status = 'over'; s.result = '1-0'
  hub.forget()
  const w2 = client('ann')
  w2.say({ t: 'join', id, seal: Buffer.from(JSON.stringify(s)).toString('base64url') + '.' + mac })
  assert.ok(w2.last('missing')); assert.equal(w2.game, undefined)
})

test('floods are cut off and input is cleaned', () => {
  const a = client('ann')
  let ok = true
  for (let i = 0; i < 60; i++) ok = a.say({ t: 'ping' }) && ok
  assert.equal(ok, false)
  assert.equal(cleanName('<b>Ann</b>   Lee'), 'bAnnb Lee'); assert.equal(cleanName('  '), 'Guest')
  assert.equal(parseTc('0+0'), undefined); assert.equal(parseTc('99+1'), undefined); assert.equal(parseTc('none'), null)
})
