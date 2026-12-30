// 판과 돌을 그리는 공용 붓
export const INK = '#2b1a0c';

/** 나뭇결 판. seed 가 같으면 결도 같다. */
export function wood(ctx, w, h, { base = '#dcab62', grain = '120, 70, 20', seed = 1 } = {}) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  let s = seed * 9301 + 49297;
  const rnd = () => { s = (s * 9301 + 49297) % 233280; return s / 233280; };
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, w, h);
  ctx.clip();
  for (let i = 0; i < 46; i += 1) {
    const x = rnd() * w;
    const sway = (rnd() - 0.5) * w * 0.08;
    ctx.strokeStyle = `rgba(${grain}, ${0.03 + rnd() * 0.08})`;
    ctx.lineWidth = w * (0.001 + rnd() * 0.007);
    ctx.beginPath();
    ctx.moveTo(x, -1);
    ctx.bezierCurveTo(x + sway, h * 0.3, x - sway, h * 0.7, x + sway * 0.4, h + 1);
    ctx.stroke();
  }
  ctx.restore();
}

export function stone(ctx, x, y, r, side, alpha = 1) {
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.fillStyle = 'rgba(40, 20, 5, 0.32)';
  ctx.beginPath();
  ctx.arc(x + r * 0.1, y + r * 0.16, r * 0.99, 0, 7);
  ctx.fill();
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.42, r * 0.08, x, y, r);
  if (side === 0) { g.addColorStop(0, '#6a6d72'); g.addColorStop(0.45, '#27292c'); g.addColorStop(1, '#0c0d0e'); }
  else { g.addColorStop(0, '#ffffff'); g.addColorStop(0.65, '#f1efe9'); g.addColorStop(1, '#c4bfb2'); }
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
  ctx.restore();
}

export function ring(ctx, x, y, r, color, width) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.stroke();
}

export function dot(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, 7);
  ctx.fill();
}

export const ease = (t) => 1 - (1 - t) ** 3;
export const mix = (a, b, t) => a + (b - a) * t;
