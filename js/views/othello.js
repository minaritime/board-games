import { PASS, cell, xy } from '../games/othello.js';
import { dot, stone } from './paint.js';

const N = 8;

export const othelloView = {
  size: () => ({ w: N, h: N }),
  duration: 260,
  draw(ctx, game, ui) {
    ctx.fillStyle = '#1f7a4d';
    ctx.fillRect(0, 0, N, N);
    ctx.strokeStyle = 'rgba(4, 40, 24, 0.75)';
    ctx.lineWidth = 0.035;
    ctx.beginPath();
    for (let i = 0; i <= N; i += 1) { ctx.moveTo(i, 0); ctx.lineTo(i, N); ctx.moveTo(0, i); ctx.lineTo(N, i); }
    ctx.stroke();
    for (const x of [2, 6]) for (const y of [2, 6]) dot(ctx, x, y, 0.07, 'rgba(4, 40, 24, 0.9)');
    const flipping = new Set(ui.anim ? game.flippedNow : []);
    for (let y = 0; y < N; y += 1) {
      for (let x = 0; x < N; x += 1) {
        const c = cell(x, y);
        const p = game.b[c];
        if (!p) continue;
        if (!flipping.has(c)) { stone(ctx, x + 0.5, y + 0.5, 0.42, p - 1); continue; }
        const t = ui.anim.t;
        ctx.save();
        ctx.translate(x + 0.5, y + 0.5);
        ctx.scale(Math.max(0.06, Math.abs(1 - 2 * t)), 1);
        stone(ctx, 0, 0, 0.42, t < 0.5 ? 2 - p : p - 1);
        ctx.restore();
      }
    }
    if (game.last && game.last !== PASS) { const p = xy(game.last); dot(ctx, p.x + 0.5, p.y + 0.5, 0.1, '#e2452c'); }
    if (!ui.canMove) return;
    for (const m of game.legalMoves()) {
      if (m === PASS) continue;
      const p = xy(m);
      if (m === ui.hover) stone(ctx, p.x + 0.5, p.y + 0.5, 0.42, game.turn, 0.5);
      else dot(ctx, p.x + 0.5, p.y + 0.5, 0.1, 'rgba(0, 0, 0, 0.32)');
    }
  },
  hit(x, y) { return x < 0 || y < 0 || x >= N || y >= N ? null : cell(Math.floor(x), Math.floor(y)); },
  click(c, game) { return c !== null && game.legal(c) ? { move: c } : {}; },
  /** 둘 곳이 없으면 저절로 넘어간다. */
  forced: (game) => (game.legalMoves()[0] === PASS ? PASS : null),
};
