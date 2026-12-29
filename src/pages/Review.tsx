import { Chess } from 'chess.js'
import { useEffect, useMemo, useState } from 'react'
import { Board } from '../components/Board.tsx'
import { useScore } from '../components/LocalGame.tsx'
import { EvalBar, MoveList, usePly } from '../components/parts.tsx'
import { accuracy, GRADE_LABEL, judge, type Verdict } from '../lib/coach.ts'
import { analyse, useEngineFailed } from '../lib/engine.ts'
import { fenAt, replay, resultText } from '../lib/game.ts'
import { go, Link } from '../lib/router.tsx'
import { games, randomId, saveGame, START } from '../lib/store.ts'

export function ReviewList() {
  const list = games.use()
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const load = () => {
    const input = text.trim()
    const chess = new Chess()
    try { chess.loadPgn(input) } catch { return setError('That does not look like a PGN. Copy the whole game text, including the moves.') }
    const history = chess.history({ verbose: true })
    if (!history.length) return setError('No moves found in that text.')
    const h = chess.getHeaders()
    const id = randomId().slice(0, 12)
    saveGame({ id, date: Date.now(), white: h.White && h.White !== '?' ? h.White : 'White', black: h.Black && h.Black !== '?' ? h.Black : 'Black', result: h.Result ?? '*', reason: '', fen: h.FEN ?? START, moves: history.map(m => m.lan) })
    go(`/review/${id}`)
  }
  return (
    <div className="page">
      <h1>Review</h1>
      <p className="lead">See where a game turned, move by move.</p>
      <div className="choose">
        <section>
          <h2>Your games</h2>
          {list.length ? <ul className="history">{list.map(g => (
            <li key={g.id}><Link to={`/review/${g.id}`}><strong>{g.white} vs {g.black}</strong><span>{g.result === '1/2-1/2' ? '½–½' : g.result.replace('-', '–')}</span><small>{new Date(g.date).toLocaleDateString()}, {Math.ceil(g.moves.length / 2)} moves</small></Link></li>
          ))}</ul> : <p className="quiet">Finished games are saved here, in this browser. <Link to="/play">Play one</Link></p>}
        </section>
        <section className="setup">
          <h2>Paste a game</h2>
          <label className="field">PGN from any chess site<textarea rows={7} value={text} onChange={e => { setText(e.target.value); setError('') }} placeholder="1. e4 e5 2. Nf3 Nc6 …" /></label>
          {error && <p className="notice bad" role="alert">{error}</p>}
          <button className="btn primary" onClick={load} disabled={!text.trim()}>Review this game</button>
        </section>
      </div>
    </div>
  )
}

export function Review({ id }: { id: string }) {
  const saved = games.use().find(g => g.id === id)
  if (!saved) return <div className="page narrow"><h1>Game not found</h1><p className="lead">Games are kept in the browser they were played in.</p><Link className="btn" to="/review">All games</Link></div>
  return <ReviewGame key={id} saved={saved} />
}

function ReviewGame({ saved }: { saved: NonNullable<ReturnType<typeof games.get>[number]> }) {
  const game = useMemo(() => replay(saved.fen, saved.moves), [saved])
  const view = usePly(game)
  const [verdicts, setVerdicts] = useState<Record<number, Verdict>>({})
  const [flipped, setFlipped] = useState(false)
  const failed = useEngineFailed()
  const total = game.plies.length

  useEffect(() => {
    let live = true
    view.setPly(0)
    void (async () => {
      for (let i = 1; i <= total && live; i++) {
        const before = fenAt(game, i - 1)
        const a = await analyse(before)
        const b = i === total && game.over ? null : await analyse(fenAt(game, i))
        if (live) setVerdicts(v => ({ ...v, [i]: judge(before, game.plies[i - 1].uci, a, b) }))
      }
    })()
    return () => { live = false }
  }, [game])

  const ready = Object.keys(verdicts).length
  const score = useScore(view.fen)
  const v = verdicts[view.ply]
  const bad = Object.entries(verdicts).filter(([, x]) => x.better && x.grade !== 'inaccuracy').map(([k]) => Number(k))
  const nextBad = bad.find(k => k > view.ply)
  const side = (c: 'w' | 'b') => {
    const mine = Object.entries(verdicts).filter(([k]) => game.plies[Number(k) - 1].move.color === c).map(([, x]) => x)
    const count = (g: string) => mine.filter(x => x.grade === g).length
    return <tr><th scope="row">{c === 'w' ? saved.white : saved.black}</th><td>{ready === total ? `${Math.round(accuracy(mine.map(x => x.loss)))}%` : '…'}</td><td>{count('inaccuracy')}</td><td>{count('mistake')}</td><td>{count('blunder')}</td></tr>
  }
  return (
    <div className="table">
      <div className="stage solo">
        <div className="boardrow">
          <EvalBar {...score} flip={flipped} />
          <Board fen={view.fen} flip={flipped} last={view.last} />
        </div>
      </div>
      <aside className="side">
        <p className="crumb"><Link to="/review">Review</Link> / {saved.result === '*' && !saved.reason ? 'Unfinished game' : resultText(saved.result, saved.reason, null)}</p>
        {failed && <p className="notice bad" role="alert">The chess engine could not load. Reload the page to try again.</p>}
        <table className="summary"><thead><tr><th scope="col">Player</th><th scope="col">Accuracy</th><th scope="col">?!</th><th scope="col">?</th><th scope="col">??</th></tr></thead><tbody>{side('w')}{side('b')}</tbody></table>
        <div className={'coach ' + (v?.grade ?? '')} aria-live="polite">
          <h2>{v ? GRADE_LABEL[v.grade] : ready < total ? `Checking move ${ready + 1} of ${total}` : view.ply ? '' : 'Ready'}</h2>
          <p>{v?.text ?? (ready < total ? 'You can step through while the engine works.' : bad.length ? `${bad.length} ${bad.length === 1 ? 'move' : 'moves'} worth a closer look.` : 'No serious mistakes by either side.')}</p>
          {bad.length > 0 && <button className="btn small" disabled={!nextBad} onClick={() => view.setPly(nextBad!)}>{nextBad ? 'Next mistake' : 'No more mistakes'}</button>}
        </div>
        <MoveList game={game} ply={view.ply} onPly={view.setPly} verdicts={verdicts} />
        <div className="row tools"><button className="btn" onClick={() => setFlipped(!flipped)}>Flip board</button></div>
      </aside>
    </div>
  )
}
