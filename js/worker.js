import { chooseMove, replay } from './registry.js';
import { judgeBaduk, searchBaduk } from './ai/baduk-ai.js';

self.onmessage = ({ data }) => {
  const { id, task, game: name, config, moves, level } = data;
  const game = replay(name, config, moves);
  let value;
  if (task === 'judge') value = judgeBaduk(game);
  else if (task === 'search') value = searchBaduk(game, level);
  else value = chooseMove(name, game, level, config, 1, moves);
  self.postMessage({ id, value });
};
