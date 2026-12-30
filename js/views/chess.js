import { from, promo, to } from '../games/chess.js';
import { drawChessPiece } from './chess-pieces.js';
import { dot, ring } from './paint.js';
import { pickAndMove, slide } from './pieces.js';

const N = 8;
const isMine = (game, sq) => !!game.b[sq] && game.b[sq] >> 3 === game.turn;
const placer = (flipped) => (sq) => {
  const x = sq & 7;
  const y = 7 - (sq >> 4);
  return flipped ? { x: 7 - x + 0.5, y: 7 - y + 0.5 } : { x: x + 0.5, y: y + 0.5 };
};

export const chessView = {
  size: () => ({ w: N, h: N }),
  duration: 200,
  draw(ctx, game, ui) {
    const place = placer(ui.flipped);
    for (let y = 0; y < N; y += 1) for (let x = 0; x < N; x += 1) {
      ctx.fillStyle = (x + y) % 2 ? '#a9754a' : '#efd9b4';
      ctx.fillRect(x, y, 1.01, 1.01);
    }
    const shade = (sq, color) => { const p = place(sq); ctx.fillStyle = color; ctx.fillRect(p.x - 0.5, p.y - 0.5, 1, 1); };
    if (game.last) { shade(game.last.from, 'rgba(240, 200, 40, 0.4)'); shade(game.last.to, 'rgba(240, 200, 40, 0.5)'); }
    if (ui.selected !== null) shade(ui.selected, 'rgba(60, 150, 90, 0.6)');
    if (game.inCheck()) shade(game.kings[game.turn], 'rgba(215, 50, 30, 0.6)');
    for (let sq = 0; sq < 120; sq += 1) {
      const p = game.b[sq];
      if (sq & 0x88 || !p) continue;
      const at = slide(ui, sq, place, game.last);
      drawChessPiece(ctx, p & 7, p >> 3, at.x, at.y, 1.06);
    }
    if (ui.selected === null) return;
    for (const m of game.legalMoves()) {
      if (from(m) !== ui.selected) continue;
      const p = place(to(m));
      if (game.b[to(m)]) ring(ctx, p.x, p.y, 0.44, 'rgba(40, 120, 70, 0.75)', 0.08);
      else dot(ctx, p.x, p.y, 0.14, 'rgba(40, 120, 70, 0.6)');
    }
  },
  hit(x, y, game, ui) {
    if (x < 0 || y < 0 || x >= N || y >= N) return null;
    const cx = Math.floor(ui.flipped ? N - x : x);
    const cy = Math.floor(ui.flipped ? N - y : y);
    return (7 - cy) * 16 + cx;
  },
  click(square, game, ui) {
    return pickAndMove({ square, selected: ui.selected, moves: game.legalMoves(), fromOf: from, toOf: to, isMine: (s) => isMine(game, s) });
  },
  drawChoice(ctx, m, side) { drawChessPiece(ctx, promo(m), side, 0.5, 0.5); },
  choiceName: (m) => ['', '', '나이트', '비숍', '룩', '퀸'][promo(m)],
};
