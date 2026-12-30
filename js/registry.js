// 게임 규칙과 봇을 이름으로 찾는 곳
import { Alkkagi } from './games/alkkagi.js';
import { Baduk } from './games/baduk.js';
import { Chess } from './games/chess.js';
import { Janggi } from './games/janggi.js';
import { Omok } from './games/omok.js';
import { Othello } from './games/othello.js';
import { chooseAlkkagi } from './ai/alkkagi-ai.js';
import { chooseBaduk } from './ai/baduk-ai.js';
import { chooseChess } from './ai/chess-ai.js';
import { chooseJanggi } from './ai/janggi-ai.js';
import { chooseOmok } from './ai/omok-ai.js';
import { chooseOthello } from './ai/othello-ai.js';

const RULES = { omok: Omok, baduk: Baduk, alkkagi: Alkkagi, janggi: Janggi, chess: Chess, othello: Othello };
const BOTS = {
  omok: chooseOmok, baduk: chooseBaduk, alkkagi: chooseAlkkagi, janggi: chooseJanggi, chess: chooseChess, othello: chooseOthello,
};

export const createGame = (id, config) => new RULES[id](config);

export function replay(id, config, moves) {
  const game = createGame(id, config);
  for (const m of moves) game.play(m);
  return game;
}

export const chooseMove = (id, game, level, config, timeScale, moves) => BOTS[id](game, level, config, timeScale, moves);
