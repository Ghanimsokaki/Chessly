import { useEffect, useMemo, useState } from 'react'
import type { Color } from 'chess.js'
import { Board } from '../components/Board.tsx'
import { Clock, MoveList, PlayerBar, Segmented, usePly } from '../components/parts.tsx'
import { replay, resultText } from '../lib/game.ts'
import { online, useOnline } from '../lib/online.ts'
import { go, Link } from '../lib/router.tsx'
import { playSan } from '../lib/sounds.ts'
import { playerName, saveGame, START } from '../lib/store.ts'
import { opposite } from '../lib/tactics.ts'

const TIMES: [string, string, string][] = [
  ['1+0', '1 min', 'Bullet'], ['3+2', '3 min + 2 s', 'Blitz'], ['5+0', '5 min', 'Blitz'],
  ['10+0', '10 min', 'Rapid'], ['15+10', '15 min + 10 s', 'Rapid'], ['30+0', '30 min', 'Classical'],
]
export const timeLabel = (tc: string) => tc === 'none' ? 'No clock' : TIMES.find(t => t[0] === tc)?.[1] ?? tc

function useConnection() {
  useEffect(() => online.attach(), [])
  const s = useOnline()
  useEffect(() => { if (s.open) { const id = online.opened(); if (id) go(`/game/${id}`) } }, [s.open])
  return s
}
const ConnectionNotice = ({ link }: { link: string }) => link === 'down' ? <p className="notice bad" role="status">Connection lost. Reconnecting…</p> : null

export function Online() {
  const s = useConnection()
  const saved = playerName.use()
  const [name, setName] = useState(saved)
  const [tc, setTc] = useState('10+0')
  const [color, setColor] = useState<'w' | 'b' | 'random'>('random')
  const [untimed, setUntimed] = useState(false)
  const commit = () => { const n = name.trim().slice(0, 20); if (n !== saved) online.rename(n) }
  const ready = s.link === 'open'

  if (s.seeking) return (
    <div className="page narrow">
      <h1>Looking for an opponent</h1>
      <p className="lead">{timeLabel(s.seeking)}. {s.lobby.online > 1 ? `${s.lobby.online - 1} ${s.lobby.online === 2 ? 'other person is' : 'other people are'} here now.` : 'Nobody else is here yet. The game starts as soon as someone picks the same time.'}</p>
      <ConnectionNotice link={s.link} />
      <div className="row"><button className="btn" onClick={online.unseek}>Stop looking</button><Link className="btn" to="/play">Play a bot instead</Link></div>
    </div>
  )
  return (
    <div className="page">
      <h1>Play a person</h1>
      <ConnectionNotice link={s.link} />
      {s.error && <p className="notice bad" role="alert">{s.error}</p>}
      <div className="choose">
        <div>
          <label className="field">Your name<input value={name} maxLength={20} placeholder="Guest" autoComplete="nickname" onChange={e => setName(e.target.value)} onBlur={commit} onKeyDown={e => e.key === 'Enter' && commit()} /></label>
          <fieldset className="times"><legend>Time for each player</legend>
            {TIMES.map(([v, text, kind]) => (
              <label key={v}><input type="radio" name="tc" checked={tc === v} onChange={() => setTc(v)} /><span><strong>{text}</strong><small>{s.lobby.seeks.includes(v) ? 'Someone is waiting' : kind}</small></span></label>
            ))}
          </fieldset>
        </div>
        <div className="setup">
          <button className="btn primary big" disabled={!ready} onClick={() => online.seek(tc)}>{ready ? 'Find an opponent' : 'Connecting…'}</button>
          <p className="quiet">Matches you with the next person who picks the same time.{ready && s.lobby.online > 1 ? ` ${s.lobby.online} people here now.` : ''}</p>
          <hr />
          <h2>Challenge a friend</h2>
          <Segmented label="Your colour" value={color} onChange={setColor} options={[['w', 'White'], ['random', 'Random'], ['b', 'Black']]} />
          <label className="switch"><input type="checkbox" checked={untimed} onChange={e => setUntimed(e.target.checked)} /> Play without a clock</label>
          <button className="btn" disabled={!ready} onClick={() => online.create(untimed ? 'none' : tc, color)}>Create a link</button>
        </div>
      </div>
    </div>
  )
}

export function OnlineGame({ id }: { id: string }) {
  const s = useConnection()
  useEffect(() => { online.join(id); return () => online.leave() }, [id])
  const g = s.game
  const moves = g?.moves
  const game = useMemo(() => replay(START, moves ?? []), [moves])
  const view = usePly(game)
  const [flipped, setFlipped] = useState(false)
  const [sure, setSure] = useState(false)
  const [copied, setCopied] = useState(false)

  const n = game.plies.length
  const [heard, setHeard] = useState(0)
  useEffect(() => { if (n > heard && heard + 2 >= n) playSan(game.plies[n - 1].move.san); setHeard(n) }, [n])
  useEffect(() => { if (g?.next && g.you) go(`/game/${g.next}`) }, [g?.next])
  useEffect(() => {
    if (g?.status === 'over' && g.moves.length > 1 && g.result && g.result !== '*') saveGame({ id: g.id, date: Date.now(), white: g.players.w?.name ?? 'White', black: g.players.b?.name ?? 'Black', result: g.result, reason: g.reason ?? '', fen: START, moves: g.moves })
  }, [g?.status])

  if (s.missing) return (
    <div className="page narrow"><h1>This game is not available</h1><p className="lead">The link may be wrong or expired, or your friend closed the page before you joined. Ask them to keep it open, or make a new link.</p>
      <div className="row"><button className="btn primary" onClick={() => online.join(id)}>Try again</button><Link className="btn" to="/online">New game</Link></div></div>
  )
  if (!g) return <div className="page narrow"><h1>Opening the game…</h1><ConnectionNotice link={s.link} /></div>

  const url = `${location.origin}/game/${id}`
  if (g.status === 'waiting') return (
    <div className="page narrow">
      <h1>Send this link to a friend</h1>
      <p className="lead">{timeLabel(g.tc)}. You play {g.you === 'w' ? 'White' : 'Black'}. The game starts when they open it, so keep this page open.</p>
      <ConnectionNotice link={s.link} />
      <div className="share"><input readOnly value={url} aria-label="Invite link" onFocus={e => e.target.select()} />
        <button className="btn primary" onClick={async () => {
          try { await navigator.clipboard.writeText(url); setCopied(true) } catch { document.querySelector<HTMLInputElement>('.share input')?.select() }
        }}>{copied ? 'Copied' : 'Copy link'}</button></div>
      <Link to="/online">Cancel</Link>
    </div>
  )

  const you = g.you
  const down: Color = flipped ? opposite(you ?? 'w') : you ?? 'w'
  const foe = you && opposite(you)
  const playing = g.status === 'playing'
  const turn = game.chess.turn()
  const bar = (c: Color) => {
    const p = g.players[c]
    return <PlayerBar name={p?.name ?? 'Guest'} sub={c === you ? 'You' : p && !p.online ? 'Disconnected' : undefined} avatar={c + 'k'} color={c} fen={view.fen}>
      {g.clock && <Clock ms={g.clock[c]} running={g.running === c} at={s.at} />}
    </PlayerBar>
  }
  return (
    <div className="table">
      <div className="stage">
        {bar(opposite(down))}
        <div className="boardrow"><Board fen={view.fen} flip={down === 'b'} movable={playing && view.live && turn === you ? you : null} onMove={online.move} last={view.last} /></div>
        {bar(down)}
      </div>
      <aside className="side">
        <ConnectionNotice link={s.link} />
        {!playing ? (
          <div className="result" role="status">
            <h2>{resultText(g.result ?? '*', g.reason ?? '', you)}</h2>
            {foe && g.rematch.includes(foe) && !g.rematch.includes(you!) && <p>{g.players[foe]?.name} wants a rematch.</p>}
            <div className="row">
              {you && <button className="btn primary" disabled={g.rematch.includes(you) || !g.players[foe!]?.online} onClick={() => online.say('rematch')}>{g.rematch.includes(you) ? 'Waiting for a reply' : g.rematch.includes(foe!) ? 'Accept rematch' : 'Rematch'}</button>}
              {n > 1 && g.result !== '*' && <Link className="btn" to={`/review/${g.id}`}>Review game</Link>}
              <Link className="btn" to="/online">New game</Link>
            </div>
          </div>
        ) : <p className="task" role="status">{!you ? 'You are watching this game.' : turn === you ? 'Your move.' : `${g.players[foe!]?.name} is thinking.`}{g.clock && n < 2 ? ' Clocks start after both first moves.' : ''}</p>}
        {playing && foe && g.drawOffer === foe && <div className="notice"><p>{g.players[foe]?.name} offers a draw.</p><div className="row"><button className="btn small" onClick={() => online.say('draw')}>Accept</button><button className="btn small" onClick={() => online.say('nodraw')}>Decline</button></div></div>}
        <MoveList game={game} ply={view.ply} onPly={view.setPly} />
        <div className="row tools">
          {playing && you && (sure
            ? <><button className="btn danger" onClick={() => { online.say('resign'); setSure(false) }}>{n < 2 ? 'Yes, call it off' : 'Yes, resign'}</button><button className="btn" onClick={() => setSure(false)}>Keep playing</button></>
            : <><button className="btn" onClick={() => setSure(true)}>{n < 2 ? 'Call off' : 'Resign'}</button><button className="btn" disabled={g.drawOffer === you || n < 2} onClick={() => online.say('draw')}>{g.drawOffer === you ? 'Draw offered' : 'Offer draw'}</button></>)}
          <button className="btn" onClick={() => setFlipped(!flipped)}>Flip board</button>
        </div>
      </aside>
    </div>
  )
}
