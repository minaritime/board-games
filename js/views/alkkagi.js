import { BOARD, MAX_SPEED, RADIUS, STEP } from '../games/alkkagi.js';
import { ring, stone, wood } from './paint.js';

const PAD = 9; // 판 바깥 여백: 돌이 떨어지는 모습이 보이는 자리
const PULL = 34; // 이만큼 당기면 가장 세다
const FALL_TIME = 0.35;

export const alkkagiView = {
  size: () => ({ w: BOARD + PAD * 2, h: BOARD + PAD * 2 }),
  bare: true,
  drag: true,
  draw(ctx, game, ui) {
    ctx.save();
    ctx.translate(PAD, PAD);
    if (ui.flipped) { ctx.translate(BOARD, BOARD); ctx.rotate(Math.PI); }
    ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.fillRect(ui.flipped ? -1.6 : 1.6, ui.flipped ? -2.4 : 2.4, BOARD, BOARD);
    wood(ctx, BOARD, BOARD, { seed: 5 });
    ctx.strokeStyle = 'rgba(43, 26, 12, 0.6)';
    ctx.lineWidth = 0.22;
    ctx.beginPath();
    for (let i = 0; i < 19; i += 1) {
      const p = 5 + i * 5;
      ctx.moveTo(5, p); ctx.lineTo(95, p); ctx.moveTo(p, 5); ctx.lineTo(p, 95);
    }
    ctx.stroke();
    for (const [i, s] of game.stones.entries()) {
      if (!s.on) {
        const t = ui.falling?.get(i);
        if (t !== undefined && t < 1) upright(ctx, s, RADIUS * (1 - t * 0.6), ui.flipped, 1 - t);
        continue;
      }
      upright(ctx, s, RADIUS, ui.flipped);
      if (i === game.last && !ui.canMove && !ui.falling) ring(ctx, s.x, s.y, RADIUS * 0.45, '#d8432b', 0.6);
    }
    if (ui.aim) drawAim(ctx, game.stones[ui.aim.i], ui.aim);
    else if (ui.canMove && ui.hover !== null) ring(ctx, game.stones[ui.hover].x, game.stones[ui.hover].y, RADIUS + 0.8, '#d8432b', 0.7);
    ctx.restore();
  },
  toBoard(x, y, ui) {
    const p = { x: x - PAD, y: y - PAD };
    return ui.flipped ? { x: BOARD - p.x, y: BOARD - p.y } : p;
  },
  hit(x, y, game, ui) {
    const p = this.toBoard(x, y, ui);
    let best = null;
    let near = RADIUS * 1.7;
    game.stones.forEach((s, i) => {
      if (!s.on || s.side !== game.turn) return;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < near) { near = d; best = i; }
    });
    return best;
  },
  /** 당긴 만큼 반대쪽으로 튕긴다. */
  aim(i, x, y, game, ui) {
    const p = this.toBoard(x, y, ui);
    const s = game.stones[i];
    const dx = s.x - p.x;
    const dy = s.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < RADIUS) return { i, power: 0 };
    const power = Math.min(1, (d - RADIUS) / PULL);
    return { i, power, vx: (dx / d) * power * MAX_SPEED, vy: (dy / d) * power * MAX_SPEED };
  },
  release: ({ i, power, vx, vy }) => (power > 0.03 ? { i, vx, vy } : null),
  /** 실제 물리로 굴러가는 모습을 보여 주고 끝나면 알린다. */
  animate(game, move, ui, repaint) {
    return new Promise((resolve) => {
      const g = game.copy();
      g.shoot(move);
      ui.falling = new Map();
      let before = performance.now();
      let debt = 0;
      let isMoving = true;
      const frame = (now) => {
        const dt = Math.min(0.05, (now - before) / 1000);
        before = now;
        debt += dt;
        const wasOn = g.stones.map((s) => s.on);
        while (isMoving && debt >= STEP) { isMoving = g.step(); debt -= STEP; }
        for (const [i, t] of ui.falling) ui.falling.set(i, t + dt / FALL_TIME);
        g.stones.forEach((s, i) => { if (wasOn[i] && !s.on) ui.falling.set(i, 0); });
        repaint(g);
        if (isMoving || [...ui.falling.values()].some((t) => t < 1)) { ui.frame = requestAnimationFrame(frame); return; }
        ui.falling = null;
        resolve();
      };
      ui.frame = requestAnimationFrame(frame);
    });
  },
};

/** 판을 돌려 앉아도 빛은 늘 같은 쪽에서 비친다. */
function upright(ctx, s, r, isFlipped, alpha = 1) {
  ctx.save();
  ctx.translate(s.x, s.y);
  if (isFlipped) ctx.rotate(Math.PI);
  stone(ctx, 0, 0, r, s.side, alpha);
  ctx.restore();
}

function drawAim(ctx, s, { power, vx, vy }) {
  ring(ctx, s.x, s.y, RADIUS + 0.8, '#d8432b', 0.7);
  if (!power) return;
  const v = Math.hypot(vx, vy);
  const ux = vx / v;
  const uy = vy / v;
  const from = RADIUS + 1.5;
  const len = from + 6 + power * 26;
  const tip = { x: s.x + ux * (len + 3.4), y: s.y + uy * (len + 3.4) };
  ctx.strokeStyle = `hsl(${40 - power * 36}, 85%, 45%)`;
  ctx.fillStyle = ctx.strokeStyle;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(s.x + ux * from, s.y + uy * from);
  ctx.lineTo(s.x + ux * len, s.y + uy * len);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(tip.x, tip.y);
  ctx.lineTo(s.x + ux * len - uy * 2.2, s.y + uy * len + ux * 2.2);
  ctx.lineTo(s.x + ux * len + uy * 2.2, s.y + uy * len - ux * 2.2);
  ctx.fill();
}

