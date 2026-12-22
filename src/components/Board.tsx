import { Chess, type Color, type Square } from 'chess.js'
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { NAME } from '../lib/tactics.ts'

export const Piece = ({ code }: { code: string }) => <svg viewBox="0 0 40 40" aria-hidden="true"><use href={`#${code}`} /></svg>

interface Placed { id: number; code: string; square: Square }
interface Props {
  fen: string
  flip?: boolean
  /** Which side the person may move right now. */
  movable?: Color | 'both' | null
  onMove?: (uci: string) => void
  last?: string
  stars?: string[]
  hint?: string
  arrow?: string
  label?: string
}

let nextId = 1
/** Gives each piece a stable identity across positions, so moves can slide. */
function track(prev: Placed[], fen: string): Placed[] {
  const now = new Chess(fen, { skipValidation: true }).board().flat().filter(p => p !== null)
    .map(p => ({ code: p.color + p.type, square: p.square }))
  const pool = [...prev]
  const take = (f: (p: Placed) => boolean) => { const i = pool.findIndex(f); return i < 0 ? undefined : pool.splice(i, 1)[0] }
  const kept = now.map(p => take(o => o.code === p.code && o.square === p.square))
  return now.map((p, i) => ({ ...p, id: (kept[i] ?? take(o => o.code === p.code) ?? { id: nextId++ }).id })).sort((a, b) => a.id - b.id)
}

export function Board({ fen, flip = false, movable = null, onMove, last, stars = [], hint, arrow, label = 'Chess board' }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const memory = useRef<Placed[]>([])
  const pieces = useMemo(() => track(memory.current, fen), [fen])
  useLayoutEffect(() => { memory.current = pieces }, [pieces])
  const chess = useMemo(() => new Chess(fen, { skipValidation: true }), [fen])

  const [picked, setPicked] = useState<Square | null>(null)
  const [drag, setDrag] = useState<{ from: Square; x: number; y: number; moved: boolean; again: boolean } | null>(null)
  const [promo, setPromo] = useState<{ from: Square; to: Square } | null>(null)
  const [focus, setFocus] = useState<Square>('e2')
  const [dropped, setDropped] = useState<string | null>(null)
  useEffect(() => { setPicked(null); setPromo(null); setDrag(null) }, [fen, movable])

  const active = !!onMove && (movable === 'both' || movable === chess.turn())
  const moves = useMemo(() => (picked && active ? chess.moves({ square: picked, verbose: true }) : []), [chess, picked, active])
  const files = flip ? 'hgfedcba' : 'abcdefgh'
  const ranks = flip ? '12345678' : '87654321'
  const at = (sq: string) => ({ x: files.indexOf(sq[0]), y: ranks.indexOf(sq[1]) })
  const own = (sq: Square) => active && chess.get(sq)?.color === chess.turn()

  const attempt = (from: Square, to: Square, byDrag = false) => {
    const options = chess.moves({ square: from, verbose: true }).filter(m => m.to === to)
    if (!options.length) return false
    if (options.length > 1) { setPromo({ from, to }); setPicked(null); return true }
    setDropped(byDrag ? to : null)
    setPicked(null)
    onMove!(from + to)
    return true
  }
  const press = (sq: Square) => {
    setFocus(sq)
    if (picked && picked !== sq && attempt(picked, sq)) return
    setPicked(own(sq) && picked !== sq ? sq : null)
  }
  const locate = (e: PointerEvent) => {
    const r = root.current!.getBoundingClientRect()
    const x = ((e.clientX - r.left) / r.width) * 8
    const y = ((e.clientY - r.top) / r.height) * 8
    return { x, y, sq: x >= 0 && x < 8 && y >= 0 && y < 8 ? (files[Math.floor(x)] + ranks[Math.floor(y)]) as Square : null }
  }
  const down = (e: PointerEvent) => {
    if (e.button || promo) return
    const { x, y, sq } = locate(e)
    if (!sq) return
    setFocus(sq)
    if (own(sq)) {
      root.current!.setPointerCapture(e.pointerId)
      setDrag({ from: sq, x, y, moved: false, again: picked === sq })
      setPicked(sq)
    } else if (picked && !attempt(picked, sq)) setPicked(null)
  }
  const move = (e: PointerEvent) => {
    if (!drag) return
    const { x, y } = locate(e)
    setDrag({ ...drag, x, y, moved: drag.moved || Math.hypot(x - drag.x, y - drag.y) > 0.12 })
  }
  const up = (e: PointerEvent) => {
    if (!drag) return
    const { sq } = locate(e)
    if (sq && sq !== drag.from) attempt(drag.from, sq, true)
    else if (drag.again && !drag.moved) setPicked(null)
    setDrag(null)
  }
  const keys = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]
    if (step) {
      const { x, y } = at(focus)
      const sq = (files[Math.max(0, Math.min(7, x + step[0]))] + ranks[Math.max(0, Math.min(7, y + step[1]))]) as Square
      setFocus(sq)
      root.current!.querySelector<HTMLElement>(`[data-sq=${sq}]`)?.focus()
    } else if (e.key === 'Enter' || e.key === ' ') press(focus)
    else if (e.key === 'Escape') { setPicked(null); setPromo(null) }
    else return
    e.preventDefault()
    e.stopPropagation()
  }

  const checked = chess.isCheck() ? chess.findPiece({ type: 'k', color: chess.turn() })[0] : null
  const line = arrow && [at(arrow.slice(0, 2)), at(arrow.slice(2, 4))]

  return (
    <div className={'board' + (active ? ' active' : '')} ref={root} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
      <div className="squares" role="group" aria-label={label} onKeyDown={keys}>
        {[...ranks].flatMap((r, y) => [...files].map((f, x) => {
          const sq = (f + r) as Square
          const p = chess.get(sq)
          const target = moves.some(m => m.to === sq)
          const cls = ['sq', (x + y) % 2 ? 'dark' : 'light']
          if (last && (last.startsWith(sq) || last.slice(2, 4) === sq)) cls.push('last')
          if (picked === sq) cls.push('picked')
          if (hint === sq) cls.push('hinted')
          if (checked === sq) cls.push('check')
          if (target) cls.push(p ? 'take' : 'dot')
          const what = p ? `${p.color === 'w' ? 'white' : 'black'} ${NAME[p.type]}` : 'empty'
          return (
            <button key={sq} type="button" data-sq={sq} className={cls.join(' ')} tabIndex={focus === sq ? 0 : -1}
              aria-label={`${sq}, ${what}${target ? ', legal move' : ''}${stars.includes(sq) ? ', star' : ''}`} aria-pressed={picked === sq}>
              {y === 7 && <span className="file">{f}</span>}
              {x === 0 && <span className="rank">{r}</span>}
            </button>
          )
        }))}
      </div>
      {stars.map(s => <svg key={s} className="star" viewBox="0 0 40 40" aria-hidden="true" style={{ transform: `translate(${at(s).x * 100}%, ${at(s).y * 100}%)` }}><path d="M20 8l3.6 7.9 8.6.9-6.4 5.8 1.8 8.5-7.6-4.3-7.6 4.3 1.8-8.5-6.4-5.8 8.6-.9z" /></svg>)}
      {pieces.map(p => {
        const held = drag?.from === p.square && drag.moved
        const pos = held ? { x: drag.x - 0.5, y: drag.y - 0.5 } : at(p.square)
        return <div key={p.id} data-piece={p.code} className={'piece' + (held ? ' held' : '') + (dropped === p.square ? ' still' : '')} style={{ transform: `translate(${pos.x * 100}%, ${pos.y * 100}%)` }}><Piece code={p.code} /></div>
      })}
      {line && (
        <svg className="arrow" viewBox="0 0 8 8" aria-hidden="true">
          <defs><marker id="tip" viewBox="0 0 4 4" refX="2.2" refY="2" markerWidth="2.6" markerHeight="2.6" orient="auto"><path d="M0 0L4 2L0 4z" /></marker></defs>
          <line x1={line[0].x + 0.5} y1={line[0].y + 0.5} x2={line[1].x + 0.5} y2={line[1].y + 0.5} markerEnd="url(#tip)" />
        </svg>
      )}
      {promo && (
        <div className="promo" role="dialog" aria-label="Promote to" onPointerDown={e => { e.stopPropagation(); if (e.target === e.currentTarget) setPromo(null) }}>
          <div style={{ left: `${at(promo.to).x * 12.5}%`, [at(promo.to).y === 0 ? 'top' : 'bottom']: 0 }}>
            {['q', 'n', 'r', 'b'].map((t, i) => (
              <button key={t} type="button" autoFocus={i === 0} aria-label={NAME[t as 'q']} onClick={() => { const m = promo.from + promo.to + t; setPromo(null); onMove!(m) }}><Piece code={chess.turn() + t} /></button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
