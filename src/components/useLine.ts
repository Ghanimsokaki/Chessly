import { Chess } from 'chess.js'
import { useCallback, useEffect, useRef, useState } from 'react'
import { play, playSan } from '../lib/sounds.ts'
import { parseUci } from '../lib/tactics.ts'

/** Drives a "find the moves" exercise: checks each try and plays the replies. */
export function useLine(start: string, line: string[], opts: { anyMate?: boolean; before?: string; onDone?: (clean: boolean) => void }) {
  const init = { fen: start, last: opts.before, i: 0, status: 'playing' as 'playing' | 'wrong' | 'solved', clean: true }
  const [s, setS] = useState(init)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  const tryMove = useCallback((uci: string) => {
    if (s.status === 'solved' || s.i % 2) return
    const chess = new Chess(s.fen)
    const m = chess.move(parseUci(uci))
    const right = uci === line[s.i] || (opts.anyMate && chess.isCheckmate())
    if (!right) { play('bad'); setS({ ...s, status: 'wrong', clean: false }); return }
    const done = s.i + 1 >= line.length || chess.isCheckmate()
    if (done) play('good'); else playSan(m.san)
    const next = { ...s, fen: chess.fen(), last: uci, i: s.i + 1, status: done ? 'solved' as const : 'playing' as const }
    setS(next)
    if (done) return opts.onDone?.(s.clean)
    timer.current = setTimeout(() => {
      const r = chess.move(parseUci(line[next.i]))
      playSan(r.san)
      setS({ ...next, fen: chess.fen(), last: line[next.i], i: next.i + 1 })
    }, 550)
  }, [s, line, opts])

  const solveOne = () => { setS({ ...s, clean: false }); return line[s.i] }
  return { ...s, turn: start.split(' ')[1] as 'w' | 'b', waiting: s.i % 2 === 1, tryMove, solveOne, restart: () => { clearTimeout(timer.current); setS(init) } }
}
