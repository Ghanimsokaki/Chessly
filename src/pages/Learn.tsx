import type React from 'react'
import { Chess } from 'chess.js'
import { useMemo, useState } from 'react'
import { Board } from '../components/Board.tsx'
import { Avatar } from '../components/parts.tsx'
import { useLine } from '../components/useLine.ts'
import { CHAPTERS, LESSONS, type Lesson as LessonData, type Step } from '../data/lessons.ts'
import { go, Link } from '../lib/router.tsx'
import { play, playSan } from '../lib/sounds.ts'
import { lessonsDone, startLocal } from '../lib/store.ts'
import { parseUci } from '../lib/tactics.ts'

export function Learn() {
  const done = lessonsDone.use()
  const next = LESSONS.find(l => !done.includes(l.id))
  return (
    <div className="page">
      <h1>Learn</h1>
      <p className="lead">{done.length === 0 ? 'Short lessons you play on the board. Start with how the pieces move, or jump to anything.' : next ? `${done.length} of ${LESSONS.length} lessons finished. Next: ${next.title}.` : 'You finished every lesson. Time to test it on a bot.'}</p>
      {next ? <Link className="btn primary" to={`/learn/${next.id}`}>{done.length ? 'Continue' : 'Start learning'}</Link> : <Link className="btn primary" to="/play">Play a bot</Link>}
      {CHAPTERS.map(c => (
        <section key={c.title}>
          <h2>{c.title}</h2>
          <ul className="lessons">
            {c.lessons.map(l => (
              <li key={l.id}><Link to={`/learn/${l.id}`}><Avatar code={l.piece} /><span><strong>{l.title}</strong><small>{l.summary}</small></span>{done.includes(l.id) && <span className="done">Done</span>}</Link></li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

export function Lesson({ id }: { id: string }) {
  const lesson = LESSONS.find(l => l.id === id)
  if (!lesson) return <div className="page"><h1>Lesson not found</h1><Link className="btn" to="/learn">All lessons</Link></div>
  return <LessonPlayer key={id} lesson={lesson} />
}

function LessonPlayer({ lesson }: { lesson: LessonData }) {
  const [i, setI] = useState(0)
  const [solved, setSolved] = useState(false)
  const step = lesson.steps[i]
  const final = i === lesson.steps.length - 1
  const next = LESSONS[LESSONS.indexOf(lesson) + 1]
  const finish = () => {
    setSolved(true)
    if (final && !lessonsDone.get().includes(lesson.id)) lessonsDone.set([...lessonsDone.get(), lesson.id])
  }
  const Drill = step.targets ? Targets : Line
  return (
    <Drill key={i} step={step} onDone={finish} head={
      <><p className="crumb"><Link to="/learn">Learn</Link> / {lesson.title}{lesson.steps.length > 1 && `, part ${i + 1} of ${lesson.steps.length}`}</p></>
    } foot={solved && (
      <div className="row">
        {!final && <button className="btn primary" autoFocus onClick={() => { setI(i + 1); setSolved(false) }}>Next</button>}
        {final && next && <Link className="btn primary" to={`/learn/${next.id}`}>Next lesson: {next.title}</Link>}
        {final && !next && <Link className="btn primary" to="/play">Play a bot</Link>}
        {final && lesson.practice && <button className="btn" onClick={() => {
          const p = lesson.practice!
          startLocal({ bot: p.bot, color: p.fen.split(' ')[1] as 'w', fen: p.fen, coach: true })
          go('/play/game')
        }}>{lesson.practice.label}</button>}
      </div>
    )} />
  )
}

interface DrillProps { step: Step; onDone: () => void; head: React.ReactNode; foot: React.ReactNode }

function Shell({ step, head, foot, board, status, onRestart }: Omit<DrillProps, 'onDone'> & { board: React.ReactNode; status: 'playing' | 'wrong' | 'solved'; onRestart: () => void }) {
  const [hint, setHint] = useState(false)
  return (
    <div className="table">
      <div className="stage solo"><div className="boardrow">{board}</div></div>
      <aside className="side">
        {head}
        <p className="task">{step.text}</p>
        <div aria-live="polite">
          {status === 'solved' && <p className="notice good">{step.done}</p>}
          {status === 'wrong' && <p className="notice bad">Not that one. Have another look.</p>}
          {hint && status !== 'solved' && <p className="notice">{step.hint}</p>}
        </div>
        {foot || <div className="row"><button className="btn" onClick={() => setHint(true)} disabled={hint}>Hint</button><button className="btn" onClick={onRestart}>Start over</button></div>}
      </aside>
    </div>
  )
}

function Targets({ step, onDone, head, foot }: DrillProps) {
  const [s, setS] = useState({ fen: step.fen, left: step.targets!, last: undefined as string | undefined })
  const move = (uci: string) => {
    const chess = new Chess(s.fen, { skipValidation: true })
    const m = chess.move(parseUci(uci))
    // The other side has nothing to do here, so it is always the learner's turn.
    const fen = chess.fen().replace(/ b .*/, ' w - - 0 1')
    const left = s.left.filter(t => t !== m.to)
    setS({ fen, left, last: uci })
    if (left.length) playSan(m.san); else { play('good'); onDone() }
  }
  const solved = !s.left.length
  return <Shell step={step} head={head} foot={foot} status={solved ? 'solved' : 'playing'} onRestart={() => setS({ fen: step.fen, left: step.targets!, last: undefined })}
    board={<Board fen={s.fen} movable={solved ? null : 'w'} onMove={move} stars={s.left} last={s.last} />} />
}

function Line({ step, onDone, head, foot }: DrillProps) {
  const opts = useMemo(() => ({ anyMate: step.anyMate, onDone }), [step, onDone])
  const l = useLine(step.fen, step.line!, opts)
  return <Shell step={step} head={head} foot={foot} status={l.status} onRestart={l.restart}
    board={<Board fen={l.fen} flip={l.turn === 'b'} movable={l.status === 'solved' || l.waiting ? null : l.turn} onMove={l.tryMove} last={l.last} />} />
}
