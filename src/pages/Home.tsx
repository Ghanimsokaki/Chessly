import { Avatar } from '../components/parts.tsx'
import { LESSONS } from '../data/lessons.ts'
import { BOTS } from '../lib/bots.ts'
import { Link } from '../lib/router.tsx'
import { current, lessonsDone } from '../lib/store.ts'
import { PUZZLES, usePuzzle } from './Puzzles.tsx'

const daily = PUZZLES.filter(p => p.level < 3)
const today = daily[Math.floor(Date.now() / 86_400_000) * 7 % daily.length]

export function Home() {
  const p = usePuzzle(today)
  const game = current.use()
  const done = lessonsDone.use()
  const next = LESSONS.find(l => !done.includes(l.id))
  const bot = BOTS.find(b => b.id === game?.bot)
  const doors = [
    { to: '/play', piece: 'wk', title: 'Play a bot', text: `${BOTS.length} opponents, from first-day beginner to Stockfish` },
    { to: '/online', piece: 'bk', title: 'Play a person', text: 'Quick match, or send a friend a link' },
    { to: next ? `/learn/${next.id}` : '/learn', piece: 'wn', title: 'Learn', text: done.length && next ? `Next lesson: ${next.title}` : 'Lessons you play on the board' },
    { to: '/puzzles', piece: 'bq', title: 'Puzzles', text: `${PUZZLES.length} positions with one right answer` },
  ]
  return (
    <div className="table home">
      <div className="stage solo">
        <div className="boardrow">{p.board}</div>
        <p className="caption" aria-live="polite">
          <strong>Today’s puzzle.</strong>{' '}
          {p.status === 'solved' ? <>Solved. <Link to="/puzzles">Try another</Link></> : p.status === 'wrong' ? 'Not quite. Try another move.' : p.i ? 'Good. Keep going.' : `${p.side} to move. What wins?`}
        </p>
      </div>
      <div className="side">
        <h1>Chess that teaches you while you play</h1>
        <p className="lead">Take on a bot and a coach explains each mistake as it happens. Everything is free, with no account.</p>
        {game && !game.resigned && game.moves.length > 0 && <Link className="btn primary" to="/play/game">Continue against {bot?.name ?? 'your friend'}</Link>}
        <nav className="doors" aria-label="Start here">
          {doors.map(d => <Link key={d.to} to={d.to}><Avatar code={d.piece} /><span><strong>{d.title}</strong><small>{d.text}</small></span></Link>)}
        </nav>
      </div>
    </div>
  )
}
