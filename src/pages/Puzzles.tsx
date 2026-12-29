import type React from 'react'
import { useMemo, useState } from 'react'
import { Board } from '../components/Board.tsx'
import { Segmented } from '../components/parts.tsx'
import { useLine } from '../components/useLine.ts'
import data from '../data/puzzles.json'
import { puzzleStats } from '../lib/store.ts'

export interface Puzzle { fen: string; last: string; line: string[]; theme: string; level: number }
export const PUZZLES = data as Puzzle[]
/** Stable id that survives the puzzle file being reordered or extended. */
const idOf = (p: Puzzle) => [...p.fen].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)

function record(p: Puzzle, clean: boolean) {
  const s = puzzleStats.get()
  const streak = clean ? s.streak + 1 : 0
  puzzleStats.set({ solved: [...new Set([...s.solved, idOf(p)])], streak, best: Math.max(s.best, streak) })
}

export function usePuzzle(p: Puzzle) {
  const opts = useMemo(() => ({ anyMate: p.theme.startsWith('Mate'), before: p.last, onDone: (clean: boolean) => record(p, clean) }), [p])
  const l = useLine(p.fen, p.line, opts)
  const [arrow, setArrow] = useState<string>()
  const side = l.turn === 'w' ? 'White' : 'Black'
  const board = <Board label="Puzzle board" fen={l.fen} flip={l.turn === 'b'} movable={l.status === 'solved' || l.waiting ? null : l.turn}
    onMove={u => { setArrow(undefined); l.tryMove(u) }} last={l.last} arrow={l.waiting ? undefined : arrow} />
  return { ...l, board, side, showMove: () => setArrow(l.solveOne()) }
}

type Level = 'all' | '1' | '2' | '3'
export function Puzzles() {
  const stats = puzzleStats.use()
  const [level, setLevel] = useState<Level>('1')
  const [skip, setSkip] = useState(0)
  const [seed, setSeed] = useState(0)
  const pool = useMemo(() => {
    const solved = new Set(puzzleStats.get().solved)
    const all = PUZZLES.filter(p => level === 'all' || p.level === Number(level))
    const fresh = all.filter(p => !solved.has(idOf(p)))
    return fresh.length ? fresh : all
  }, [level, seed])
  const puzzle = pool[skip % pool.length]
  const inLevel = PUZZLES.filter(p => level === 'all' || p.level === Number(level))
  return <PuzzlePlayer key={level + seed + ':' + skip} puzzle={puzzle} onNext={solved => { if (solved) { setSkip(0); setSeed(seed + 1) } else setSkip(skip + 1) }}>
    <Segmented<Level> label="Difficulty" value={level} onChange={v => { setLevel(v); setSkip(0) }} options={[['1', 'Easy'], ['2', 'Medium'], ['3', 'Hard'], ['all', 'All']]} />
    <dl className="stats">
      <div><dt>Solved here</dt><dd>{inLevel.filter(p => stats.solved.includes(idOf(p))).length} of {inLevel.length}</dd></div>
      <div><dt>Streak</dt><dd>{stats.streak}</dd></div>
      <div><dt>Best streak</dt><dd>{stats.best}</dd></div>
    </dl>
  </PuzzlePlayer>
}

function PuzzlePlayer({ puzzle, onNext, children }: { puzzle: Puzzle; onNext: (solved: boolean) => void; children: React.ReactNode }) {
  const p = usePuzzle(puzzle)
  return (
    <div className="table">
      <div className="stage solo"><div className="boardrow">{p.board}</div></div>
      <aside className="side">
        <h1>{p.side} to move</h1>
        <div aria-live="polite">
          {p.status === 'playing' && <p className="task">{p.i ? 'Good. Keep going.' : `${p.side === 'White' ? 'Black' : 'White'} just made a mistake. Find the move that punishes it.`}</p>}
          {p.status === 'wrong' && <p className="notice bad">There is something better. Try again.</p>}
          {p.status === 'solved' && <p className="notice good">Solved{p.clean ? ' first try' : ''}. Theme: {puzzle.theme.toLowerCase()}.</p>}
        </div>
        <div className="row">
          {p.status === 'solved'
            ? <button className="btn primary" autoFocus onClick={() => onNext(true)}>Next puzzle</button>
            : <><button className="btn" onClick={p.showMove} disabled={p.waiting}>Show move</button><button className="btn" onClick={() => onNext(false)}>Skip</button></>}
        </div>
        {children}
      </aside>
    </div>
  )
}
