import { useCallback, useEffect, useMemo, useState } from 'react'
import { BOTS, botMove } from '../lib/bots.ts'
import { GRADE_LABEL, judge, type Verdict } from '../lib/coach.ts'
import { analyse, getEngine, useEngineFailed } from '../lib/engine.ts'
import { fenAt, replay, resultText } from '../lib/game.ts'
import { go, Link } from '../lib/router.tsx'
import { playSan } from '../lib/sounds.ts'
import { beaten, current, playerName, saveGame, startLocal, type LocalGame as Local } from '../lib/store.ts'
import { opposite } from '../lib/tactics.ts'
import type { Analysis } from '../lib/uci.ts'
import { Board } from './Board.tsx'
import { EvalBar, MoveList, PlayerBar, usePly } from './parts.tsx'

/** A game against a bot, or two people sharing this screen. */
export function LocalGame({ saved }: { saved: Local }) {
  const bot = BOTS.find(b => b.id === saved.bot) ?? null
  const me = playerName.use() || 'You'
  const game = useMemo(() => replay(saved.fen, saved.moves), [saved.fen, saved.moves])
  const view = usePly(game)
  const [flipped, setFlipped] = useState(false)
  const [verdicts, setVerdicts] = useState<Record<number, Verdict>>({})
  const [hint, setHint] = useState<{ level: 1 | 2; uci: string } | null>(null)
  const [thinking, setThinking] = useState(false)
  const failed = useEngineFailed()

  const over = saved.resigned ? { result: saved.color === 'w' ? '0-1' : '1-0', reason: 'by resignation' } : game.over
  const turn = game.chess.turn()
  const myTurn = !over && (!bot || turn === saved.color)
  const n = game.plies.length
  const coach = !!bot && saved.coach

  const update = useCallback((p: Partial<Local>) => { const c = current.get(); if (c) current.set({ ...c, ...p }) }, [])
  const play = useCallback((uci: string) => {
    const c = current.get()
    if (!c) return
    const next = replay(c.fen, [...c.moves, uci])
    playSan(next.plies.at(-1)!.move.san)
    setHint(null)
    update({ moves: [...c.moves, uci] })
  }, [update])

  // Coach: judge my latest move. While it is my turn, look ahead so the verdict is ready sooner.
  const mineAt = coach ? (turn === saved.color ? n - 1 : n) : 0
  useEffect(() => {
    if (!coach || failed) return
    if (myTurn) void analyse(game.chess.fen())
    if (mineAt < 1 || verdicts[mineAt]) return
    let live = true
    const before = fenAt(game, mineAt - 1)
    const after = fenAt(game, mineAt)
    const ended = mineAt === n && !!game.over
    void Promise.all([analyse(before), ended ? null : analyse(after)]).then(([a, b]) => {
      if (live) setVerdicts(v => ({ ...v, [mineAt]: judge(before, game.plies[mineAt - 1].uci, a, b) }))
    })
    return () => { live = false }
  }, [coach, failed, game, myTurn, mineAt, n, verdicts])

  // Bot: reply when it is its turn.
  useEffect(() => {
    if (!bot || over || turn === saved.color || failed) return
    const stop = new AbortController()
    setThinking(true)
    const pause = new Promise(r => setTimeout(r, 450 + Math.random() * 500))
    Promise.all([botMove(getEngine(), bot, game.chess.fen(), stop.signal), pause])
      .then(([uci]) => { if (!stop.signal.aborted) { setThinking(false); play(uci) } })
      .catch(() => { /* aborted: the position changed */ })
    return () => { stop.abort(); setThinking(false) }
  }, [bot, over?.result, turn, saved.color, saved.id, game, play, failed])

  useEffect(() => {
    if (!over || n < 2) return
    const botName = bot ? `${bot.name} (${bot.rating})` : 'Black'
    const names = !bot ? ['White', 'Black'] : saved.color === 'w' ? [me, botName] : [botName, me]
    saveGame({ id: saved.id, date: Date.now(), white: names[0], black: names[1], result: over.result, reason: over.reason, fen: saved.fen, moves: saved.moves })
    const won = over.result === (saved.color === 'w' ? '1-0' : '0-1')
    if (bot && won && saved.fen.startsWith('rnbqkbnr/pppppppp') && !beaten.get().includes(bot.id)) beaten.set([...beaten.get(), bot.id])
  }, [over?.result])

  const takeBack = () => {
    const drop = !bot ? 1 : turn === saved.color ? 2 : 1
    const moves = saved.moves.slice(0, -drop)
    setVerdicts(v => Object.fromEntries(Object.entries(v).filter(([k]) => Number(k) <= moves.length)))
    setHint(null)
    update({ moves, resigned: false })
  }
  const ask = async () => {
    if (hint) return setHint({ ...hint, level: 2 })
    const fen = game.chess.fen()
    const a = await analyse(fen)
    const c = current.get()
    if (c && replay(c.fen, c.moves).chess.fen() === fen) setHint({ level: 1, uci: a.best })
  }
  const again = (color = saved.color) => { startLocal({ bot: saved.bot, color, fen: saved.fen, coach: saved.coach }); setVerdicts({}); setHint(null) }

  const down = flipped ? opposite(saved.color) : saved.color
  const verdict = coach ? verdicts[view.live ? mineAt : view.ply] : undefined
  const score = useScore(coach ? view.fen : null)
  const canTakeBack = saved.moves.length >= (bot && turn === saved.color ? 2 : 1)

  const bar = (color: 'w' | 'b') => bot && color !== saved.color
    ? <PlayerBar name={bot.name} sub={thinking ? 'Thinking…' : `Rated about ${bot.rating}`} avatar={bot.piece} color={color} fen={view.fen} start={saved.fen} />
    : <PlayerBar name={bot ? me : color === 'w' ? 'White' : 'Black'} avatar={color + (bot ? 'k' : 'p')} color={color} fen={view.fen} start={saved.fen} />

  return (
    <div className="table">
      <div className="stage">
        {bar(opposite(down))}
        <div className="boardrow">
          {coach && <EvalBar {...score} flip={down === 'b'} />}
          <Board fen={view.fen} flip={down === 'b'} movable={view.live && myTurn ? (bot ? saved.color : 'both') : null} onMove={play} last={view.last}
            hint={view.live && hint?.level === 1 ? hint.uci.slice(0, 2) : undefined}
            arrow={view.live && hint?.level === 2 ? hint.uci : undefined} />
        </div>
        {bar(down)}
      </div>
      <aside className="side">
        {failed && <p className="notice bad" role="alert">The chess engine could not load, so bots and coaching are unavailable. Reload the page to try again.</p>}
        {over ? (
          <div className="result" role="status">
            <h2>{resultText(over.result, over.reason, bot ? saved.color : null)}</h2>
            <div className="row">
              {n >= 2 && <Link className="btn primary" to={`/review/${saved.id}`}>Review game</Link>}
              <button className="btn" onClick={() => again(bot && saved.fen.startsWith('rnbqkbnr/pppppppp') ? opposite(saved.color) : saved.color)}>Play again</button>
              <Link className="btn" to="/play">Change bot</Link>
            </div>
          </div>
        ) : coach ? null : <p className="quiet">{bot ? `“${bot.hello}”` : `${turn === 'w' ? 'White' : 'Black'} to move.`}</p>}
        {coach && (
          <div className={'coach ' + (verdict?.grade ?? '')} aria-live="polite">
            <h2>{verdict ? GRADE_LABEL[verdict.grade] : 'Coach'}</h2>
            <p>{verdict?.text ?? (mineAt > 0 && view.live ? 'Looking at your move…' : `${bot!.name} says: “${bot!.hello}” Make a move and I will tell you what I think of it.`)}</p>
            {verdict?.better && view.live && !over && <button className="btn small" onClick={takeBack}>Take it back and try again</button>}
          </div>
        )}
        <MoveList game={game} ply={view.ply} onPly={view.setPly} verdicts={coach ? verdicts : undefined} />
        <div className="row tools">
          <button className="btn" onClick={takeBack} disabled={!canTakeBack}>Take back</button>
          {bot && <button className="btn" onClick={ask} disabled={!myTurn || failed || hint?.level === 2}>{hint ? 'Show move' : 'Hint'}</button>}
          <button className="btn" onClick={() => setFlipped(!flipped)}>Flip board</button>
          {!over && (bot && n >= 2
            ? <button className="btn" onClick={() => update({ resigned: true })}>Resign</button>
            : <button className="btn" onClick={() => { current.set(null); go('/play') }}>Leave</button>)}
        </div>
        {bot && <label className="switch"><input type="checkbox" checked={saved.coach} onChange={e => update({ coach: e.target.checked })} /> Coach comments on my moves</label>}
      </aside>
    </div>
  )
}

/** Engine score of a position from White's side; keeps the previous value until the next is ready. */
export function useScore(fen: string | null) {
  const [score, setScore] = useState<{ cp: number | null; mate: number | null }>({ cp: null, mate: null })
  useEffect(() => {
    if (!fen) return
    let live = true
    void analyse(fen).then((a: Analysis) => {
      const line = a.lines[0]
      if (!live) return
      const sign = fen.split(' ')[1] === 'w' ? 1 : -1
      if (line && line.pv.length) setScore({ cp: line.cp * sign, mate: line.mate === null ? null : line.mate * sign })
    })
    return () => { live = false }
  }, [fen])
  return score
}
