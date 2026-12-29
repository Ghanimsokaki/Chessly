// @ts-check
/** How a position ends the game, if it does. Shared by the server and the browser. @param {import('chess.js').Chess} chess @returns {{ result: '1-0' | '0-1' | '1/2-1/2', reason: string } | null} */
export function outcome(chess) {
  if (chess.isCheckmate()) return { result: chess.turn() === 'w' ? '0-1' : '1-0', reason: 'by checkmate' }
  if (chess.isStalemate()) return { result: '1/2-1/2', reason: 'by stalemate' }
  if (chess.isInsufficientMaterial()) return { result: '1/2-1/2', reason: 'neither side can checkmate' }
  if (chess.isThreefoldRepetition()) return { result: '1/2-1/2', reason: 'by repetition' }
  if (chess.isDraw()) return { result: '1/2-1/2', reason: 'by the fifty-move rule' }
  return null
}
