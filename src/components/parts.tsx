import type { Color } from 'chess.js'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { GRADE_MARK, winChance, type Verdict } from '../lib/coach.ts'
import { fenAt, type Replay } from '../lib/game.ts'
import { Piece } from './Board.tsx'

export function Avatar({ code }: { code: string }) {
  return <span className={'avatar ' + (code[0] === 'w' ? 'on-dark' : 'on-light')}><Piece code={code} /></span>
}

const FULL: Record<string, number> = { q: 1, r: 2, b: 2, n: 2, p: 8 }
/** Pieces this side has captured, plus its material lead. */
function Captures({ fen, color }: { fen: string; color: Color }) {
  const worth: Record<string, number> = { q: 9, r: 5, b: 3, n: 3, p: 1 }
  const count = (c: Color, t: string) => fen.split(' ')[0].split(c === 'w' ? t.toUpperCase() : t).length - 1
  const foe = color === 'w' ? 'b' : 'w'
  const taken = Object.keys(FULL).flatMap(t => Array(Math.max(0, FULL[t] - count(foe, t))).fill(foe + t) as string[])
  const lead = Object.keys(FULL).reduce((s, t) => s + worth[t] * (count(color, t) - count(foe, t)), 0)
  if (!taken.length) return null
  return <span className="captures">{taken.map((c, i) => <Piece key={i} code={c} />)}{lead > 0 && <b>+{lead}</b>}</span>
}

export function Clock({ ms, running, at }: { ms: number; running: boolean; at: number }) {
  const [, tick] = useState(0)
  useEffect(() => {
    if (!running) return
    const t = setInterval(() => tick(n => n + 1), 100)
    return () => clearInterval(t)
  }, [running])
  const left = Math.max(0, running ? ms - (performance.now() - at) : ms)
  const s = Math.floor(left / 1000)
  const text = left < 10_000 ? `0:0${(Math.floor(left / 100) / 10).toFixed(1)}` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  return <time className={'clock' + (running ? ' running' : '') + (left < 20_000 ? ' low' : '')}>{text}</time>
}

export function PlayerBar({ name, sub, avatar, color, fen, children, start }: { name: string; sub?: ReactNode; avatar: string; color: Color; fen: string; children?: ReactNode; start?: string }) {
  const standard = !start || start.startsWith('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR')
  return (
    <div className="player">
      <Avatar code={avatar} />
      <div className="who"><strong>{name}</strong>{sub && <small>{sub}</small>}{standard && <Captures fen={fen} color={color} />}</div>
      {children}
    </div>
  )
}

export function EvalBar({ cp, mate, flip }: { cp: number | null; mate: number | null; flip: boolean }) {
  const white = cp === null ? 50 : Math.max(3, Math.min(97, winChance(cp)))
  const text = cp === null ? '' : mate !== null ? `M${Math.abs(mate)}` : Math.abs(cp / 100).toFixed(1)
  const ahead = (cp ?? 0) >= 0
  return (
    <div className={'evalbar' + (flip ? ' flip' : '')} role="img" aria-label={cp === null ? 'Evaluating' : `${ahead ? 'White' : 'Black'} is ahead by ${text}`}>
      <div style={{ height: `${white}%` }} />
      <span className={ahead ? 'w' : 'b'}>{text}</span>
    </div>
  )
}

export function MoveList({ game, ply, onPly, verdicts }: { game: Replay; ply: number; onPly: (n: number) => void; verdicts?: Record<number, Verdict> }) {
  const box = useRef<HTMLOListElement>(null)
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.now')
    if (el && box.current) box.current.scrollTop = el.offsetTop - box.current.clientHeight / 2
  }, [ply, game])
  useEffect(() => {
    const key = (e: globalThis.KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea, .squares')) return
      if (e.key === 'ArrowLeft') onPly(Math.max(0, ply - 1))
      if (e.key === 'ArrowRight') onPly(Math.min(game.plies.length, ply + 1))
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [ply, onPly, game])

  const f = game.start.split(' ')
  const offset = f[1] === 'b' ? 1 : 0
  const first = Number(f[5]) || 1
  const cells = [...Array(offset).fill(null), ...game.plies.map((p, i) => ({ san: p.move.san, n: i + 1 }))] as ({ san: string; n: number } | null)[]
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => cells.slice(i * 2, i * 2 + 2))
  return (
    <div className="moves">
      <ol ref={box}>
        {!rows.length && <li className="quiet">Moves will appear here.</li>}
        {rows.map((row, i) => (
          <li key={i}><span>{first + i}</span>{row.map((c, j) => c
            ? <button key={j} type="button" className={(c.n === ply ? 'now ' : '') + (verdicts?.[c.n]?.grade ?? '')} onClick={() => onPly(c.n)}>{c.san}{verdicts?.[c.n] && GRADE_MARK[verdicts[c.n].grade]}</button>
            : <i key={j}>…</i>)}</li>
        ))}
      </ol>
      <div className="steps">
        {([['First', 0, 'M7 5v10M15 5l-6 5 6 5'], ['Back', ply - 1, 'M12 5l-5 5 5 5'], ['Forward', ply + 1, 'M8 5l5 5-5 5'], ['Latest', game.plies.length, 'M13 5v10M5 5l6 5-6 5']] as const).map(([name, to, d]) => (
          <button key={name} type="button" aria-label={`${name} move`} disabled={to < 0 || to > game.plies.length || to === ply} onClick={() => onPly(to)}><svg viewBox="0 0 20 20"><path d={d} /></svg></button>
        ))}
      </div>
    </div>
  )
}

/** Tracks which ply is on screen: follows new moves, but lets the person look back. */
export function usePly(game: Replay) {
  const n = game.plies.length
  const [ply, setPly] = useState(n)
  const before = useRef(n)
  useEffect(() => { if (before.current !== n) { before.current = n; setPly(n) } }, [n])
  const shown = Math.min(ply, n)
  return { ply: shown, setPly, live: shown === n, fen: fenAt(game, shown), last: shown ? game.plies[shown - 1].uci : undefined }
}

export function Segmented<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <fieldset className="segmented"><legend>{label}</legend><div>
      {options.map(([v, text]) => <label key={v}><input type="radio" name={label} checked={value === v} onChange={() => onChange(v)} /><span>{text}</span></label>)}
    </div></fieldset>
  )
}
