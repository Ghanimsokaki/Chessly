# Chessly

Play and learn chess in the browser. Free, with no account and no ads.

- **Bots**: nine opponents from about 250 to full-strength Stockfish. A coach grades each of your moves, says why a mistake is a mistake, and lets you take it back.
- **People**: quick match by time control, or a private link for a friend. Clocks, draw offers, rematches and spectators.
- **Learn**: 18 lessons played on the board, from how the rook moves to king and pawn endings.
- **Puzzles**: positions from engine games, each checked to have one right answer.
- **Review**: step through any finished game, or paste a PGN, to see accuracy and turning points.

## Run it

Needs Node 22.18 or newer.

```bash
npm install
npm run dev      # game server on :3000, site on :5173
npm test
npm run build && npm start   # production, everything on :3000
```

## How it fits together

| Path | What it does |
| --- | --- |
| `src/` | React app. Bots, coach and review run Stockfish in a Web Worker on the player's device. |
| `server/hub.js` | Online games: matching, move checking, clocks, results. No socket or HTTP code. |
| `api/ws.js` | The same server as a Vercel Function. |
| `server/index.js` | The same server as an ordinary Node process, also serving `dist/`. |
| `scripts/make-puzzles.ts` | Adds puzzles to `src/data/puzzles.json` (`npm run puzzles`). |

Progress, saved games and settings live in the browser's local storage.

### Online games and hosting

Games are held in server memory. Each update also gives the players a signed copy of the game, so it resumes if the server restarts. Set `GAME_SECRET` to a long random string so that copies stay valid across restarts.

The players in one game must reach the same server process. A single Node process always satisfies this. Vercel normally sends light traffic to one instance, but it can start more under load, and players on different instances cannot see each other. If the site gets busy, host `npm start` on one always-on server, or add a shared store such as Redis.

## Licence

GPL-3.0, because it ships [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPL-3.0, in `public/engine`). The pieces are by [Cburnett and Rfc1394](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces/Standard), CC BY-SA 3.0, taken from cm-chessboard. The typeface is Bricolage Grotesque, SIL Open Font License.
