import { PASS } from '../games/janggi.js';
import { decide, pickNoisy, Searcher } from './search.js';

const LEVELS = [
  { scoreDepth: 1, noise: 380, slip: 0.35, quiesce: false },
  { scoreDepth: 1, noise: 170, slip: 0.08, quiesce: false },
  { scoreDepth: 2, noise: 75, slip: 0.02, quiesce: true },
  { depth: 40, time: 3500, quiesce: true },
];
const OPENING_PLIES = 4;

export function chooseJanggi(game, levelNo, config, timeScale = 1, moves = []) {
  const level = LEVELS[levelNo];
  const options = { quiesce: level.quiesce, nullMove: true, reduce: true, pass: PASS };
  if (levelNo > 1 && moves.length < OPENING_PLIES) {
    const se = new Searcher(game, { time: 20000, options });
    return pickNoisy(se.scoreAll(3).filter((s) => s.m !== PASS), 14);
  }
  // 상대가 쉬었고 점수에서 앞서면 함께 쉬어 점수로 끝낸다.
  if (game.passes === 1 && !game.inCheck()) {
    const pts = game.points();
    if (pts[game.turn] > pts[game.turn ^ 1] && moves.length > 60) return PASS;
  }
  return decide(game, { ...level, time: level.time * timeScale }, options);
}
