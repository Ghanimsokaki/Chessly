import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { after, test } from 'node:test'
import { Chess } from 'chess.js'
import { nodeEngine } from '../scripts/node-engine.ts'
import { LESSONS } from '../src/data/lessons.ts'
import { judge, winChance } from '../src/lib/coach.ts'
import { parseUci } from '../src/lib/tactics.ts'

const { uci, quit } = nodeEngine()
after(quit)

/** Lessons whose move is a principle or a named choice rather than the engine's only answer. */
const TAUGHT = new Set(['castling', 'opening', 'check'])

for (const lesson of LESSONS) test(`lesson: ${lesson.id}`, async () => {
  for (const s of lesson.steps) {
    assert.ok(s.text && s.hint && s.done)
    if (s.targets) {
      // Breadth-first over the lone pieces: every target set must be reachable.
      let layer = [{ fen: s.fen, left: [...s.targets] }]
      let ok = false
      for (let d = 0; d < 6 && !ok; d++) {
        const seen = new Map<string, (typeof layer)[0]>()
        for (const n of layer) for (const m of new Chess(n.fen, { skipValidation: true }).moves({ verbose: true })) {
          const left = n.left.filter(t => t !== m.to)
          const fen = m.after.replace(/ b .*/, ' w - - 0 1')
          if (!left.length) ok = true
          seen.set(fen + left, { fen, left })
        }
        layer = [...seen.values()]
      }
      assert.ok(ok, `unreachable: ${s.fen}`)
      continue
    }
    const chess = new Chess(s.fen)
    for (const [i, u] of s.line!.entries()) {
      if (i % 2 === 0 && !TAUGHT.has(lesson.id)) {
        const best = (await uci.search(chess.fen(), { depth: 14 })).lines[0]
        const at = chess.fen()
        chess.move(parseUci(u))
        if (chess.isCheckmate()) continue
        const reply = (await uci.search(chess.fen(), { depth: 14 })).lines[0]
        const loss = winChance(best.cp) - winChance(-reply.cp)
        assert.ok(loss < 8, `${u} in ${at} loses ${loss.toFixed(1)}; engine prefers ${best.pv[0]}`)
      } else chess.move(parseUci(u))
    }
    if (s.anyMate) assert.ok(chess.isCheckmate(), s.fen)
  }
})

test('every puzzle is legal, and mate puzzles end in mate', () => {
  const file = new URL('../src/data/puzzles.json', import.meta.url)
  assert.ok(existsSync(file))
  const puzzles = JSON.parse(readFileSync(file, 'utf8'))
  assert.ok(puzzles.length >= 60)
  for (const p of puzzles) {
    const c = new Chess(p.fen)
    for (const u of p.line) c.move(parseUci(u))
    assert.equal(p.line.length % 2, 1)
    assert.equal(c.isCheckmate(), p.theme.startsWith('Mate'), p.fen)
  }
})

async function verdict(fen: string, move: string) {
  const before = await uci.search(fen, { depth: 12 })
  const c = new Chess(fen); c.move(parseUci(move))
  return judge(fen, move, before, c.isGameOver() ? null : await uci.search(c.fen(), { depth: 12 }))
}
test('coach names the piece you hung', async () => {
  const v = await verdict('rnbqkbnr/ppp1pppp/8/3p4/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', 'd1g4')
  assert.equal(v.grade, 'blunder')
  assert.match(v.text, /leaves your queen on g4 open to Bxg4/)
})
test('coach spots allowed mate, missed mate and mate itself', async () => {
  const a = await verdict('rnbqkbnr/pppp1ppp/8/4p3/8/5P2/PPPPP1PP/RNBQKBNR w KQkq - 0 2', 'g2g4')
  assert.match(a.text, /allows checkmate in 1/)
  const m = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1'
  assert.match((await verdict(m, 'd1d8')).text, /is checkmate/)
  assert.match((await verdict('6k1/5ppp/8/8/8/7r/5PP1/3R2K1 w - - 0 1', 'd1d2')).text, /misses checkmate in 1|allows/)
})
