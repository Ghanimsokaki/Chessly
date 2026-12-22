import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js'

export const VALUE: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }
export const NAME: Record<PieceSymbol, string> = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' }

export const parseUci = (u: string) => ({ from: u.slice(0, 2) as Square, to: u.slice(2, 4) as Square, promotion: u[4] })
export const opposite = (c: Color): Color => (c === 'w' ? 'b' : 'w')

export function material(chess: Chess, color: Color): number {
  let sum = 0
  for (const p of chess.board().flat()) if (p) sum += p.color === color ? VALUE[p.type] : -VALUE[p.type]
  return sum
}

/** Enemy pieces the piece on `sq` attacks that are worth attacking: more valuable, undefended, or the king. */
export function threatsFrom(chess: Chess, sq: Square): { type: PieceSymbol; square: Square }[] {
  const me = chess.get(sq)
  if (!me) return []
  return chess.board().flat().flatMap(p => {
    if (!p || p.color === me.color || !chess.attackers(p.square, me.color).includes(sq)) return []
    const loose = p.type !== 'p' && chess.attackers(p.square, p.color).length === 0
    return p.type === 'k' || VALUE[p.type] > VALUE[me.type] || loose ? [{ type: p.type, square: p.square }] : []
  })
}

/** Net material the mover gains when `line` is played out from `fen`. */
export function swing(fen: string, line: string[]): number {
  const chess = new Chess(fen)
  const me = chess.turn()
  const start = material(chess, me)
  for (const u of line) try { chess.move(parseUci(u)) } catch { break }
  return material(chess, me) - start
}
