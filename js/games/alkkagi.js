// 알까기: 마찰과 충돌만 있는 원판 물리. 판은 100 x 100, 돌이 중심까지 밖으로 나가면 떨어진다.
export const BOARD = 100;
export const RADIUS = 3.5;
export const MAX_SPEED = 235;
const FRICTION = 150; // 초마다 줄어드는 속도
const BOUNCE = 0.94;
export const STEP = 1 / 240;
const MAX_STEPS = 3000;

function lineUp(n) {
  const rows = n <= 5 ? [n] : [Math.ceil(n / 2), Math.floor(n / 2)];
  return rows.flatMap((count, row) => {
    const gap = Math.min(18, 80 / count);
    return Array.from({ length: count }, (_, i) => ({ x: 50 + (i - (count - 1) / 2) * gap, y: 88 - row * 14 }));
  });
}

export class Alkkagi {
  constructor({ stones = 7 } = {}) {
    const mine = lineUp(stones);
    this.stones = [
      ...mine.map((p) => ({ side: 0, x: p.x, y: p.y, vx: 0, vy: 0, on: true })),
      ...mine.map((p) => ({ side: 1, x: BOARD - p.x, y: BOARD - p.y, vx: 0, vy: 0, on: true })),
    ];
    this.turn = 0;
    this.last = null;
  }

  left(side) {
    let n = 0;
    for (const s of this.stones) if (s.on && s.side === side) n += 1;
    return n;
  }

  legal(m) {
    const s = this.stones[m?.i];
    return !this.result() && !!s && s.on && s.side === this.turn && Number.isFinite(m.vx) && Number.isFinite(m.vy)
      && Math.sqrt(m.vx * m.vx + m.vy * m.vy) <= MAX_SPEED + 0.001;
  }

  /** 돌을 튕기고 멈출 때까지 진행한다. */
  play(m) {
    this.shoot(m);
    for (let i = 0; i < MAX_STEPS && this.step(); i += 1);
    this.settle();
  }

  shoot({ i, vx, vy }) {
    this.stones[i].vx = vx;
    this.stones[i].vy = vy;
    this.last = i;
  }

  settle() {
    for (const s of this.stones) { s.vx = 0; s.vy = 0; }
    this.turn ^= 1;
  }

  /** 한 걸음 진행하고, 아직 움직이는 돌이 있으면 true */
  step() {
    const st = this.stones;
    let isMoving = false;
    for (let i = 0; i < st.length; i += 1) {
      const s = st[i];
      if (!s.on || (s.vx === 0 && s.vy === 0)) continue;
      const v = Math.sqrt(s.vx * s.vx + s.vy * s.vy);
      const next = v - FRICTION * STEP;
      if (next <= 0) { s.vx = 0; s.vy = 0; continue; }
      isMoving = true;
      s.vx *= next / v;
      s.vy *= next / v;
      s.x += s.vx * STEP;
      s.y += s.vy * STEP;
      if (s.x < 0 || s.x > BOARD || s.y < 0 || s.y > BOARD) s.on = false;
    }
    if (!isMoving) return false;
    for (let i = 0; i < st.length; i += 1) {
      const a = st[i];
      if (!a.on) continue;
      for (let j = i + 1; j < st.length; j += 1) {
        const b = st[j];
        if (!b.on) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 >= 4 * RADIUS * RADIUS || d2 === 0) continue;
        collide(a, b, dx, dy, Math.sqrt(d2));
      }
    }
    return true;
  }

  copy() {
    const g = Object.create(Alkkagi.prototype);
    g.stones = this.stones.map((s) => ({ side: s.side, x: s.x, y: s.y, vx: s.vx, vy: s.vy, on: s.on }));
    g.turn = this.turn;
    g.last = this.last;
    return g;
  }

  result() {
    const a = this.left(0);
    const z = this.left(1);
    if (a && z) return null;
    return { winner: a === z ? -1 : a ? 0 : 1 };
  }
}

function collide(a, b, dx, dy, d) {
  const nx = dx / d;
  const ny = dy / d;
  const push = (2 * RADIUS - d) / 2;
  a.x -= nx * push; a.y -= ny * push;
  b.x += nx * push; b.y += ny * push;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (rel <= 0) return;
  const j = (rel * (1 + BOUNCE)) / 2;
  a.vx -= j * nx; a.vy -= j * ny;
  b.vx += j * nx; b.vy += j * ny;
}
