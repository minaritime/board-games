// 오목과 바둑 화면: 줄이 교차하는 자리에 돌을 놓는다.
import { PASS } from '../games/baduk.js';
import { dot, INK, ring, stone, wood } from './paint.js';

const STARS = { 9: [2, 4, 6], 13: [3, 6, 9], 15: [3, 7, 11], 19: [3, 9, 15] };

function drawGrid(ctx, n) {
  wood(ctx, n, n, { seed: n });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  for (let i = 0; i < n; i += 1) {
    ctx.moveTo(0.5, i + 0.5); ctx.lineTo(n - 0.5, i + 0.5);
    ctx.moveTo(i + 0.5, 0.5); ctx.lineTo(i + 0.5, n - 0.5);
  }
  ctx.stroke();
  const s = STARS[n];
  for (const x of s) for (const y of s) if (n > 13 || x === s[1] === (y === s[1])) dot(ctx, x + 0.5, y + 0.5, 0.1, INK);
}

function stoneView(sizeOf, colorAt, extras) {
  return {
    size: (config) => ({ w: sizeOf(config), h: sizeOf(config) }),
    draw(ctx, game, ui) {
      const n = sizeOf(ui.config);
      drawGrid(ctx, n);
      const popping = ui.anim ? ui.anim.t : 1;
      for (let m = 0; m < n * n; m += 1) {
        const c = colorAt(game, m);
        if (c < 0) continue;
        const isLast = m === game.last;
        const isDead = game.final?.dead.has(m);
        const r = isLast ? 0.47 * (1.18 - 0.18 * popping) : 0.47;
        stone(ctx, (m % n) + 0.5, Math.floor(m / n) + 0.5, r, c, isDead ? 0.45 : 1);
      }
      if (game.last !== null && game.last >= 0) {
        const c = colorAt(game, game.last);
        if (c >= 0) dot(ctx, (game.last % n) + 0.5, Math.floor(game.last / n) + 0.5, 0.13, '#d8432b');
      }
      extras(ctx, game, n, ui);
      if (ui.hover !== null && ui.canMove && game.legal(ui.hover)) {
        stone(ctx, (ui.hover % n) + 0.5, Math.floor(ui.hover / n) + 0.5, 0.47, game.turn, 0.45);
      }
    },
    hit(x, y, game, ui) {
      const n = sizeOf(ui.config);
      const cx = Math.floor(x);
      const cy = Math.floor(y);
      return cx < 0 || cy < 0 || cx >= n || cy >= n ? null : cy * n + cx;
    },
    click(cell, game) { return cell !== null && game.legal(cell) ? { move: cell } : {}; },
    duration: 130,
  };
}

export const omokView = stoneView(() => 15, (g, m) => g.at(m), (ctx, game, n, ui) => {
  if (ui.canMove) {
    ctx.strokeStyle = 'rgba(200, 45, 25, 0.85)';
    ctx.lineWidth = 0.07;
    for (const m of game.forbiddenMoves()) {
      const x = (m % n) + 0.5;
      const y = Math.floor(m / n) + 0.5;
      ctx.beginPath();
      ctx.moveTo(x - 0.17, y - 0.17); ctx.lineTo(x + 0.17, y + 0.17);
      ctx.moveTo(x + 0.17, y - 0.17); ctx.lineTo(x - 0.17, y + 0.17);
      ctx.stroke();
    }
  }
  for (const m of game.winningLine()) ring(ctx, (m % n) + 0.5, Math.floor(m / n) + 0.5, 0.36, '#e2452c', 0.09);
});

export const badukView = {
  ...stoneView((config) => config.size, (g, m) => g.board[m] - 1, (ctx, game, n) => {
    if (!game.final) return;
    game.final.owner.forEach((o, m) => {
      if (o < 0 || (game.board[m] && !game.final.dead.has(m))) return;
      ctx.fillStyle = o === 0 ? '#111' : '#fff';
      ctx.fillRect((m % n) + 0.36, Math.floor(m / n) + 0.36, 0.28, 0.28);
    });
  }),
  skip: { label: '통과', move: PASS },
};
