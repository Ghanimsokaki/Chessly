import { Chess } from 'chess.js'
import type { Analysis } from './uci.ts'
import { NAME, VALUE, parseUci, swing, threatsFrom } from './tactics.ts'

export type Grade = 'best' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'
export interface Verdict { grade: Grade; loss: number; text: string; better?: { uci: string; san: string } }

export const GRADE_LABEL: Record<Grade, string> = {
  best: 'Best move', good: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder',
}
export const GRADE_MARK: Record<Grade, string> = { best: '', good: '', inaccuracy: '?!', mistake: '?', blunder: '??' }

/** Chance of winning (0–100) for a centipawn score. Curve fitted by Lichess on real games. */
export const winChance = (cp: number) => 100 / (1 + Math.exp(-0.00368208 * cp))

const list = (names: string[]) => names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`

/** One sentence fragment on what a move does, e.g. "forks the king and rook". */
export function describe(fen: string, uci: string): string {
  const chess = new Chess(fen)
  const m = chess.move(parseUci(uci))
  if (chess.isCheckmate()) return 'is checkmate'
  const hits = threatsFrom(chess, m.to)
  if (hits.length > 1) return `forks the ${list(hits.map(h => NAME[h.type]))}`
  if (m.captured) {
    const recaptured = chess.moves({ verbose: true }).some(r => r.to === m.to)
    return recaptured ? `trades on ${m.to}, taking the ${NAME[m.captured]}` : `wins a ${NAME[m.captured]} for free`
  }
  if (m.promotion) return `promotes to a ${NAME[m.promotion]}`
  if (m.isKingsideCastle() || m.isQueensideCastle()) return 'castles, tucking the king away and bringing a rook into play'
  if (chess.isCheck()) return 'gives check'
  if (hits.length) return `attacks the ${NAME[hits[0].type]} on ${hits[0].square}`
  if ((m.piece === 'n' || m.piece === 'b') && /[18]/.test(m.from[1])) return `develops the ${NAME[m.piece]}`
  if (m.piece === 'p' && /^[cdef][45]$/.test(m.to)) return 'claims space in the centre'
  if (chess.attackers(m.from, m.color === 'w' ? 'b' : 'w').length && m.piece !== 'p') return `moves the ${NAME[m.piece]} out of danger`
  return 'improves your position'
}

/** Judge a move given engine analysis of the position before it and after it. */
export function judge(fen: string, uci: string, before: Analysis, after: Analysis | null): Verdict {
  const chess = new Chess(fen)
  const best = before.lines[0]
  const bestUci = best?.pv[0] ?? before.best
  const move = chess.move(parseUci(uci))
  if (chess.isCheckmate()) return { grade: 'best', loss: 0, text: `${move.san} is checkmate. Well played.` }

  const reply = after?.lines[0]
  const mine = reply ? -reply.cp : 0 // no reply means stalemate or another draw
  const loss = uci === bestUci ? 0 : Math.max(0, winChance(best?.cp ?? 0) - winChance(mine))
  const grade: Grade = uci === bestUci ? 'best' : loss < 5 ? 'good' : loss < 10 ? 'inaccuracy' : loss < 20 ? 'mistake' : 'blunder'
  if (grade === 'best' || grade === 'good') return { grade, loss, text: `${move.san} ${describe(fen, uci)}.` }

  const better = { uci: bestUci, san: new Chess(fen).move(parseUci(bestUci)).san }
  let why = 'gives away some of your advantage'
  if ((best?.cp ?? 0) < 60) why = 'makes your position harder to defend'
  if (chess.isDraw() || chess.isStalemate()) why = 'lets the game end in a draw'
  else if (reply?.mate && reply.mate > 0) why = `allows checkmate in ${reply.mate}`
  else if (best?.mate && best.mate > 0) why = `misses checkmate in ${best.mate}`
  else if (reply) {
    const answer = new Chess(chess.fen()).move(parseUci(reply.pv[0]))
    const net = swing(chess.fen(), reply.pv.slice(0, 5))
    if (net >= 1 && answer.captured && VALUE[answer.captured] >= 1) why = `leaves your ${NAME[answer.captured]} on ${answer.to} open to ${answer.san}`
    else if (net >= 2) why = `loses material after ${answer.san}`
    else if (swing(fen, best.pv.slice(0, 5)) >= 2) why = 'misses a chance to win material'
  }
  return { grade, loss, better, text: `${move.san} ${why}. ${better.san} was stronger: it ${describe(fen, bestUci)}.` }
}

/** Accuracy (0–100) for one side from its win-chance losses. */
export const accuracy = (losses: number[]) =>
  losses.length ? losses.reduce((s, l) => s + Math.max(0, Math.min(100, 103.17 * Math.exp(-0.04354 * l) - 3.17)), 0) / losses.length : 100
