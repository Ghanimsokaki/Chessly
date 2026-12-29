/**
 * Each step is one of:
 *  - targets: move the lone piece(s) until every listed square has been visited
 *  - line:    find the moves; even entries are yours, odd entries are the reply
 */
export interface Step {
  text: string
  fen: string
  targets?: string[]
  line?: string[]
  /** Accept any checkmate, not only the listed one. */
  anyMate?: boolean
  hint: string
  done: string
}
export interface Lesson { id: string; title: string; summary: string; piece: string; steps: Step[]; practice?: { fen: string; bot: string; label: string } }
export interface Chapter { title: string; lessons: Lesson[] }

export const CHAPTERS: Chapter[] = [
  {
    title: 'How the pieces move',
    lessons: [
      { id: 'rook', title: 'Rook', summary: 'Straight lines, any distance', piece: 'wr', steps: [
        { text: 'The rook moves in a straight line: up, down, left or right, as far as it likes. Collect both stars.', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', targets: ['a6', 'f6'], hint: 'Go up the a-file first, then turn right.', done: 'Rooks are strongest on open lines with nothing in the way.' },
        { text: 'A rook cannot jump over pieces. Capture by landing on an enemy piece. Take both pawns.', fen: '8/8/3p3p/8/8/8/8/3R4 w - - 0 1', targets: ['d6', 'h6'], hint: 'The first pawn is on the same file as your rook.', done: 'You capture by moving onto the piece you take.' },
      ] },
      { id: 'bishop', title: 'Bishop', summary: 'Diagonals only', piece: 'wb', steps: [
        { text: 'The bishop moves diagonally, as far as it likes. Collect the stars.', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', targets: ['f4', 'd6'], hint: 'c1 to f4 is one diagonal slide.', done: 'Notice that your bishop never left the dark squares.' },
        { text: 'Each bishop stays on one colour for the whole game. Take every pawn with this one.', fen: '8/6p1/8/2p5/8/8/1p6/B7 w - - 0 1', targets: ['b2', 'g7', 'c5'], hint: 'Start with b2, then look along the same long diagonal. From g7, drop back to f8.', done: 'That is why having both bishops is useful: together they cover every square.' },
      ] },
      { id: 'queen', title: 'Queen', summary: 'Rook and bishop in one', piece: 'wq', steps: [
        { text: 'The queen moves like a rook and a bishop combined. Collect the stars in three moves.', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', targets: ['d5', 'g8', 'g3'], hint: 'Up the d-file, then the diagonal, then straight down.', done: 'The queen is your most powerful piece, so avoid trading her for less.' },
      ] },
      { id: 'knight', title: 'Knight', summary: 'The only piece that jumps', piece: 'wn', steps: [
        { text: 'The knight moves in an L: two squares one way, then one to the side. Collect the stars.', fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', targets: ['c3', 'e4', 'f6'], hint: 'From b1: two up, one right.', done: 'A knight always lands on the opposite colour from where it started.' },
        { text: 'Knights jump over anything. Hop out from behind your pawns and take the queen.', fen: '8/8/8/3q4/8/8/PPP5/1N6 w - - 0 1', targets: ['c3', 'd5'], hint: 'c3 first. Your own pawns are not in the way.', done: 'Knights are great in crowded positions.' },
      ] },
      { id: 'king', title: 'King', summary: 'One step at a time', piece: 'wk', steps: [
        { text: 'The king moves one square in any direction. Walk him to the star.', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', targets: ['f3'], hint: 'One step diagonally, then one step up.', done: 'The king is slow, and losing him loses the game. Keep him safe.' },
        { text: 'A king may never step onto an attacked square. The black rook controls the whole d-file. Take the rook.', fen: '8/8/8/8/3r4/8/4K3/8 w - - 0 1', targets: ['d4'], hint: 'Come round by e3, which touches d4.', done: 'The rook had no defender, so the king could take it.' },
      ] },
      { id: 'pawn', title: 'Pawn', summary: 'Moves forward, captures sideways', piece: 'wp', steps: [
        { text: 'Pawns move one square forward, or two from their starting square. Reach the star.', fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', targets: ['e5'], hint: 'Start with the two-square move.', done: 'Pawns never move backwards, so think before you push one.' },
        { text: 'Pawns capture one square diagonally forward. Take both pieces.', fen: '8/8/8/5n2/4b3/3P4/8/8 w - - 0 1', targets: ['e4', 'f5'], hint: 'd3 takes e4, then e4 takes f5.', done: 'A pawn cannot capture straight ahead: a piece in front simply blocks it.' },
        { text: 'A pawn that reaches the far side becomes any piece you choose, nearly always a queen. Promote it.', fen: '8/4P3/8/8/8/8/8/8 w - - 0 1', targets: ['e8'], hint: 'Push to e8 and pick a piece.', done: 'Promotion is how most endgames are won.' },
      ] },
    ],
  },
  {
    title: 'Special moves and mate',
    lessons: [
      { id: 'castling', title: 'Castling', summary: 'Hide the king, free the rook', piece: 'wr', steps: [
        { text: 'If your king and rook have not moved and nothing stands between them, the king can jump two squares toward the rook. Castle short: move your king to g1.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', line: ['e1g1'], hint: 'Move the king from e1 to g1. The rook follows.', done: 'Castle early in most games, often within the first ten moves.' },
        { text: 'You can castle on the queen side too. The king still moves two squares. Castle long.', fen: 'r3k2r/pppqbppp/2npbn2/4p3/4P3/2NPBN2/PPPQBPPP/R3K2R w KQkq - 0 1', line: ['e1c1'], hint: 'King from e1 to c1.', done: 'You cannot castle out of check, through an attacked square, or into check.' },
      ] },
      { id: 'en-passant', title: 'En passant', summary: 'The pawn capture that surprises everyone', piece: 'bp', steps: [
        { text: 'Black just played d7 to d5, jumping past your e5 pawn. For this one move you may capture it as if it had gone only one square.', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', line: ['e5d6'], hint: 'Move your pawn diagonally to d6.', done: 'The chance lasts one move. Wait, and it is gone.' },
      ] },
      { id: 'check', title: 'Getting out of check', summary: 'Capture, block or move', piece: 'bq', steps: [
        { text: 'You are in check. Often the best answer is to capture the attacker. Find the capture.', fen: '4k3/8/8/8/8/5N2/3PPP2/3QKq2 w - - 0 1', line: ['e1f1'], hint: 'The queen is right next to your king, and undefended.', done: 'Always look first at whether the attacker can simply be taken.' },
        { text: 'You can also block the line. Shield your king with the bishop.', fen: '4r1k1/8/8/8/8/8/3P1P2/3QKB2 w - - 0 1', line: ['f1e2'], hint: 'Put the bishop on the e-file, between the rook and your king.', done: 'A knight check cannot be blocked, because knights jump.' },
      ] },
      { id: 'mate', title: 'Checkmate in one', summary: 'Finish the game', piece: 'bk', steps: [
        { text: 'Checkmate means the king is attacked and has no way out. Black’s king is stuck behind its own pawns. Finish it.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', line: ['d1d8'], anyMate: true, hint: 'Your rook has a clear path to the last rank.', done: 'This is a back-rank mate. Give your own king an escape square to avoid it.' },
        { text: 'Queen and king work together: the queen checks while your king takes away the escape squares.', fen: '4k3/8/4K3/8/8/8/8/7Q w - - 0 1', line: ['h1h8'], anyMate: true, hint: 'The black king cannot step forward, because your king guards those squares.', done: 'You will use this mate for the rest of your chess life.' },
        { text: 'Smothered mate: a knight checks a king that is boxed in by its own pieces.', fen: '6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1', line: ['e5f7'], anyMate: true, hint: 'From which square does a knight attack h8?', done: 'Only a knight can deliver this one, by jumping over the defenders.' },
      ], practice: { fen: '4k3/8/8/8/8/8/8/3QK3 w - - 0 1', bot: 'stockfish', label: 'Practise mating with a queen' } },
    ],
  },
  {
    title: 'Winning material',
    lessons: [
      { id: 'fork', title: 'The fork', summary: 'One piece, two targets', piece: 'wn', steps: [
        { text: 'A fork attacks two things at once. Your knight can check the king and hit the queen together. Do it, then collect.', fen: 'q3k3/8/8/1N6/8/8/5PPP/6K1 w - - 0 1', line: ['b5c7', 'e8d7', 'c7a8'], hint: 'Look at c7.', done: 'The king had to move, so the queen was lost. A fork with check is the hardest to escape.' },
        { text: 'Pawns fork too. Attack both knights with one push, then take one.', fen: '6k1/5ppp/8/2n1n3/8/8/3P1PPP/6K1 w - - 0 1', line: ['d2d4', 'c5e6', 'd4e5'], hint: 'Push the pawn so it attacks c5 and e5.', done: 'Only one knight can run. A pawn attack is hard to ignore, because any trade favours you.' },
      ] },
      { id: 'pin', title: 'The pin', summary: 'A piece that cannot move', piece: 'wb', steps: [
        { text: 'The knight on c6 is pinned: if it moved, your bishop would attack the king. It cannot run, so attack it again.', fen: '4k3/pp3ppp/2n5/1B6/3P4/8/PP3PPP/6K1 w - - 0 1', line: ['d4d5', 'a7a6', 'd5c6'], hint: 'Push the d-pawn at the knight.', done: 'Once a piece is pinned, pile up on it.' },
      ] },
      { id: 'skewer', title: 'The skewer', summary: 'A pin in reverse', piece: 'wr', steps: [
        { text: 'In a skewer the bigger piece stands in front. Check the king, then take what is behind it.', fen: '4q3/8/8/4k3/8/8/6PP/R5K1 w - - 0 1', line: ['a1e1', 'e5d6', 'e1e8'], hint: 'King and queen are on the same file.', done: 'Look for enemy pieces lined up on one file, rank or diagonal.' },
      ] },
      { id: 'discovery', title: 'Discovered attack', summary: 'Move one piece, unleash another', piece: 'bn', steps: [
        { text: 'Your knight is hiding the rook’s check. Move the knight somewhere it attacks the queen, and Black must answer the check first.', fen: '4k3/5ppp/q7/8/4N3/8/5PPP/4R1K1 w - - 0 1', line: ['e4c5', 'e8f8', 'c5a6'], hint: 'Which knight move attacks a6?', done: 'Two threats from one move again. Most tactics come down to that.' },
      ] },
    ],
  },
  {
    title: 'Start and finish well',
    lessons: [
      { id: 'opening', title: 'Your first opening', summary: 'The Italian Game, move by move', piece: 'wp', steps: [
        { text: 'Good openings do three jobs: take the centre, bring out pieces, castle. Begin with the king’s pawn, two squares.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', line: ['e2e4'], hint: 'The pawn in front of your king.', done: 'The pawn takes space and opens lines for your bishop and queen.' },
        { text: 'Black answers in kind. Bring out a knight so that it attacks the e5 pawn.', fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', line: ['g1f3'], hint: 'The knight on g1 goes toward the centre.', done: 'Developing with a threat gains time.' },
        { text: 'Black defends. Now aim your bishop at f7, the weakest point near Black’s king.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', line: ['f1c4'], hint: 'From c4 the bishop looks along the diagonal to f7.', done: 'f7 is guarded only by the king, so it is a natural target.' },
        { text: 'Two pieces are out and the way is clear. Get your king safe.', fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', line: ['e1g1'], hint: 'Castle: king from e1 to g1.', done: 'This is the Italian Game, played by beginners and world champions.' },
      ], practice: { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', bot: 'otto', label: 'Play this opening against Otto' } },
      { id: 'scholars', title: 'Stop the four-move mate', summary: 'You are Black this time', piece: 'bp', steps: [
        { text: 'White threatens Qxf7, checkmate. Hit the queen and block her path with one pawn move, then develop a knight to shut the second try.', fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3', line: ['g7g6', 'h5f3', 'g8f6'], hint: 'First the g-pawn. Then the knight blocks the f-file.', done: 'White’s queen has wasted time and you are already comfortable.' },
      ] },
      { id: 'ladder', title: 'The ladder mate', summary: 'Two rooks, step by step', piece: 'wr', steps: [
        { text: 'One rook holds the king on its rank while the other pushes it back. Take turns until it runs out of board.', fen: '8/4k3/R7/8/8/8/8/1R4K1 w - - 0 1', line: ['b1b7', 'e7e8', 'a6a8'], anyMate: true, hint: 'The rook on a6 guards the sixth rank. Check with the other one.', done: 'It works from anywhere on the board, without help from your king.' },
      ], practice: { fen: '8/8/8/4k3/8/8/8/RR4K1 w - - 0 1', bot: 'stockfish', label: 'Practise the ladder' } },
      { id: 'king-pawn', title: 'Bring a pawn home', summary: 'King first, pawn second', piece: 'wk', steps: [
        { text: 'In king and pawn endings your king leads. Step to d6 to take squares away from Black, then escort the pawn.', fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', line: ['e6d6', 'e8d8', 'e5e6', 'd8e8', 'e6e7', 'e8f7', 'd6d7'], hint: 'King to d6, push, push, then king to d7.', done: 'Now the pawn cannot be stopped. King in front, pawn behind: that wins.' },
      ], practice: { fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', bot: 'stockfish', label: 'Win it against Stockfish' } },
    ],
  },
]

export const LESSONS = CHAPTERS.flatMap(c => c.lessons)
