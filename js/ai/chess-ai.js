import { from, promo, to } from '../games/chess.js';
import { decide } from './search.js';

const LEVELS = [
  { scoreDepth: 1, noise: 220, slip: 0.35, quiesce: false },
  { scoreDepth: 1, noise: 90, slip: 0.08, quiesce: false },
  { scoreDepth: 2, noise: 45, slip: 0.02, quiesce: true },
  { depth: 40, time: 3500, quiesce: true },
];

// 첫 몇 수의 정석
const BOOK = `
e2e4 e7e5 g1f3 b8c6 f1b5 a7a6 b5a4 g8f6 e1g1 f8e7
e2e4 e7e5 g1f3 b8c6 f1c4 f8c5 c2c3 g8f6 d2d3 d7d6
e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 d2d3 f8e7 e1g1 e8g8
e2e4 e7e5 g1f3 b8c6 d2d4 e5d4 f3d4 g8f6 b1c3 f8b4
e2e4 e7e5 g1f3 g8f6 f3e5 d7d6 e5f3 f6e4 d2d4 d6d5
e2e4 c7c5 g1f3 d7d6 d2d4 c5d4 f3d4 g8f6 b1c3 a7a6
e2e4 c7c5 g1f3 b8c6 d2d4 c5d4 f3d4 g8f6 b1c3 e7e5
e2e4 c7c5 g1f3 e7e6 d2d4 c5d4 f3d4 a7a6 f1d3 g8f6
e2e4 e7e6 d2d4 d7d5 b1c3 g8f6 c1g5 f8e7 e4e5 f6d7
e2e4 e7e6 d2d4 d7d5 e4e5 c7c5 c2c3 b8c6 g1f3 d8b6
e2e4 c7c6 d2d4 d7d5 b1c3 d5e4 c3e4 c8f5 e4g3 f5g6
e2e4 c7c6 d2d4 d7d5 e4e5 c8f5 g1f3 e7e6 f1e2 c6c5
d2d4 d7d5 c2c4 e7e6 b1c3 g8f6 c1g5 f8e7 e2e3 e8g8
d2d4 d7d5 c2c4 c7c6 g1f3 g8f6 b1c3 d5c4 a2a4 c8f5
d2d4 g8f6 c2c4 e7e6 b1c3 f8b4 e2e3 e8g8 f1d3 d7d5
d2d4 g8f6 c2c4 g7g6 b1c3 f8g7 e2e4 d7d6 g1f3 e8g8
d2d4 g8f6 c2c4 e7e6 g1f3 b7b6 g2g3 c8b7 f1g2 f8e7
d2d4 d7d5 g1f3 g8f6 c1f4 e7e6 e2e3 f8d6 f4g3 e8g8
c2c4 e7e5 b1c3 g8f6 g1f3 b8c6 g2g3 d7d5 c4d5 f6d5
g1f3 d7d5 g2g3 g8f6 f1g2 e7e6 e1g1 f8e7 d2d3 e8g8
`.trim().split('\n').map((line) => line.split(' '));

const name = (sq) => String.fromCharCode(97 + (sq & 7)) + ((sq >> 4) + 1);
export const moveName = (m) => name(from(m)) + name(to(m)) + (promo(m) ? ' nbrq'[promo(m) - 1] : '');

function fromBook(game, moves) {
  const played = moves.map(moveName);
  const next = BOOK.filter((line) => line.length > played.length && played.every((p, i) => line[i] === p)).map((line) => line[played.length]);
  if (!next.length) return 0;
  const want = next[Math.floor(Math.random() * next.length)];
  return game.legalMoves().find((m) => moveName(m) === want) ?? 0;
}

export function chooseChess(game, levelNo, config, timeScale = 1, moves = []) {
  const level = LEVELS[levelNo];
  if (levelNo > 1 && !config.fen) {
    const booked = fromBook(game, moves);
    if (booked) return booked;
  }
  return decide(game, { ...level, time: level.time * timeScale }, { quiesce: level.quiesce, nullMove: true, reduce: true });
}
