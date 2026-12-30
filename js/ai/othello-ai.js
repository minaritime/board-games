import { decide } from './search.js';

const LEVELS = [
  { scoreDepth: 1, noise: 500, solve: 0 },
  { scoreDepth: 2, noise: 130, solve: 0 },
  { depth: 6, time: 1200, solve: 10 },
  { depth: 60, time: 3500, solve: 60 },
];

export function chooseOthello(game, levelNo, config, timeScale = 1, moves = []) {
  const only = game.legalMoves();
  if (only.length === 1) return only[0];
  const base = LEVELS[levelNo];
  const depth = game.empty <= base.solve ? 60 : base.depth;
  // 첫 수는 네 곳이 대칭이라 아무 데나 둔다.
  if (!moves.length) return only[Math.floor(Math.random() * only.length)];
  return decide(game, { ...base, depth, time: base.time * timeScale }, { quiesce: false, nullMove: false, reduce: false });
}
