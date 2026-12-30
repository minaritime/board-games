// 게임 목록: 이름, 편 이름, 고를 수 있는 설정, 화면
import { SETUPS } from './games/janggi.js';
import { alkkagiView } from './views/alkkagi.js';
import { chessView } from './views/chess.js';
import { janggiView } from './views/janggi.js';
import { othelloView } from './views/othello.js';
import { badukView, omokView } from './views/stones.js';

export const LEVELS = ['하급', '중급', '고급', '프로'];

const plain = (options) => ({ ...options });
const randomSetup = () => { const keys = Object.keys(SETUPS); return keys[Math.floor(Math.random() * keys.length)]; };

export const GAMES = [
  {
    id: 'omok', name: '오목', sides: ['흑', '백'], view: omokView, options: [], toConfig: plain,
    sample: { moves: [112, 97, 98, 126, 84, 70, 128, 114, 113, 111, 99, 85] },
  },
  {
    id: 'baduk', name: '바둑', sides: ['흑', '백'], view: badukView, toConfig: plain,
    options: [{ key: 'size', label: '판', values: [[9, '9줄'], [13, '13줄'], [19, '19줄']], initial: 9 }],
    info: (g) => g.captured.map((n) => `사석 ${n}`),
    sample: { config: { size: 9 }, moves: [40, 24, 20, 56, 60, 33, 32, 42, 41, 51, 50, 23, 22, 31, 59, 52, 30, 14] },
  },
  {
    id: 'alkkagi', name: '알까기', sides: ['흑', '백'], view: alkkagiView, toConfig: plain,
    options: [{ key: 'stones', label: '돌', values: [[5, '5개'], [7, '7개'], [9, '9개']], initial: 7 }],
    info: (g) => [0, 1].map((s) => `${g.left(s)}개`),
    sample: { config: { stones: 7 }, moves: [{ i: 1, vx: 20, vy: -205 }, { i: 8, vx: 40, vy: 190 }, { i: 5, vx: -30, vy: -150 }] },
  },
  {
    id: 'janggi', name: '장기', sides: ['초', '한'], view: janggiView,
    options: [{ key: 'setup', label: '차림', values: [['inner', '마상상마'], ['outer', '상마마상'], ['left', '상마상마'], ['right', '마상마상']], initial: 'inner' }],
    toConfig: ({ setup }, human) => (human === 0 ? { cho: setup, han: randomSetup() } : { cho: randomSetup(), han: setup }),
    info: (g) => g.points().map((n) => `${n}점`),
    sample: { config: { cho: 'left', han: 'right' }, moves: [] },
  },
  {
    id: 'chess', name: '체스', sides: ['백', '흑'], view: chessView, options: [], toConfig: plain,
    sample: { config: { fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq -' }, moves: [] },
  },
  {
    id: 'othello', name: '오델로', sides: ['흑', '백'], view: othelloView, options: [], toConfig: plain,
    info: (g) => g.count().map((n) => `${n}개`),
    sample: { moves: 'first12' },
  },
];

export const findGame = (id) => GAMES.find((g) => g.id === id);
