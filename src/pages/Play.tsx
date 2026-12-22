import { useState } from 'react'
import { LocalGame } from '../components/LocalGame.tsx'
import { Avatar, Segmented } from '../components/parts.tsx'
import { BOTS } from '../lib/bots.ts'
import { go, Link } from '../lib/router.tsx'
import { beaten, current, START, startLocal } from '../lib/store.ts'

export function ChooseBot() {
  const done = beaten.use()
  const running = current.use()
  const suggested = BOTS.find(b => !done.includes(b.id)) ?? BOTS.at(-1)!
  const [id, setId] = useState(suggested.id)
  const [color, setColor] = useState<'w' | 'b' | 'random'>('w')
  const [coach, setCoach] = useState(true)
  const bot = BOTS.find(b => b.id === id)!
  const start = () => {
    startLocal({ bot: id, color: color === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : color, fen: START, coach })
    go('/play/game')
  }
  return (
    <div className="page">
      <h1>Play a bot</h1>
      {running && !running.resigned && running.moves.length > 0 && <p><Link to="/play/game">Go back to your last game</Link></p>}
      <div className="choose">
        <div className="bots" role="radiogroup" aria-label="Opponent">
          {BOTS.map(b => (
            <label key={b.id} className="bot">
              <input type="radio" name="bot" checked={id === b.id} onChange={() => setId(b.id)} />
              <Avatar code={b.piece} />
              <span><strong>{b.name}</strong><small>{b.about}</small></span>
              <span className="rating">{b.rating}{done.includes(b.id) && <small>Beaten</small>}</span>
            </label>
          ))}
        </div>
        <div className="setup">
          <Segmented label="Your colour" value={color} onChange={setColor} options={[['w', 'White'], ['random', 'Random'], ['b', 'Black']]} />
          <label className="switch"><input type="checkbox" checked={coach} onChange={e => setCoach(e.target.checked)} /> Coach comments on my moves</label>
          <button className="btn primary big" onClick={start}>Play {bot.name}</button>
          <p className="quiet">Ratings are approximate. Take-backs and hints are always allowed.</p>
          <button className="btn" onClick={() => { startLocal({ bot: null, color: 'w', fen: START, coach: false }); go('/play/game') }}>Two players on this device</button>
        </div>
      </div>
    </div>
  )
}

export function PlayGame() {
  const saved = current.use()
  if (!saved) return <div className="page"><h1>No game in progress</h1><Link className="btn primary" to="/play">Choose a bot</Link></div>
  return <LocalGame key={saved.id} saved={saved} />
}
