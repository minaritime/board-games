// 오델로 규칙과 형세 평가 (10x10 판, 테두리 한 칸)
const W = 10;
const DIRS = [1, -1, W, -W, W + 1, W - 1, -W + 1, -W - 1];
export const PASS = 101;
export const cell = (x, y) => (y + 1) * W + x + 1;
export const xy = (c) => ({ x: (c % W) - 1, y: Math.floor(c / W) - 1 });
const CELLS = Array.from({ length: 64 }, (_, i) => cell(i % 8, i >> 3));
const CORNERS = [cell(0, 0), cell(7, 0), cell(0, 7), cell(7, 7)];
const NEAR = [[1, W, W + 1], [-1, W, W - 1], [1, -W, -W + 1], [-1, -W, -W - 1]]; // 귀 옆 두 칸과 대각 한 칸
const rnd32 = () => (Math.random() * 4294967296) | 0;
const Z1 = [0, 1].map(() => Int32Array.from({ length: 100 }, rnd32));
const Z2 = [0, 1].map(() => Int32Array.from({ length: 100 }, rnd32));
const SIDE1 = rnd32();
const SIDE2 = rnd32();
const WALL = 3;
const ORDER = buildOrder();

function buildOrder() {
  const o = new Int16Array(102);
  const row = [
    [100, -30, 10, 6, 6, 10, -30, 100], [-30, -50, -4, -4, -4, -4, -50, -30], [10, -4, 4, 2, 2, 4, -4, 10], [6, -4, 2, 1, 1, 2, -4, 6],
  ];
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) o[cell(x, y)] = row[y < 4 ? y : 7 - y][x];
  return o;
}

export class Othello {
  constructor() {
    this.b = new Uint8Array(100).fill(WALL);
    for (const c of CELLS) this.b[c] = 0;
    this.side = 0;
    this.empty = 64;
    this.h1 = 0;
    this.h2 = 0;
    this.stack = [];
    this.last = null;
    this.flippedNow = [];
    [[3, 4, 0], [4, 3, 0], [3, 3, 1], [4, 4, 1]].forEach(([x, y, s]) => this.put(cell(x, y), s));
  }

  get turn() { return this.side; }

  put(c, s) {
    this.b[c] = s + 1;
    this.empty -= 1;
    this.h1 ^= Z1[s][c];
    this.h2 ^= Z2[s][c];
  }

  canPlay(c, side) {
    const b = this.b;
    if (b[c]) return false;
    const me = side + 1;
    const foe = 2 - side;
    for (let i = 0; i < 8; i += 1) {
      const d = DIRS[i];
      let q = c + d;
      if (b[q] !== foe) continue;
      while (b[q] === foe) q += d;
      if (b[q] === me) return true;
    }
    return false;
  }

  movesOf(side) { return CELLS.filter((c) => this.canPlay(c, side)); }

  gen(list, onlyCaptures) {
    if (onlyCaptures) return;
    for (let i = 0; i < 64; i += 1) if (this.canPlay(CELLS[i], this.side)) list.push(CELLS[i]);
    if (!list.length && CELLS.some((c) => this.canPlay(c, this.side ^ 1))) list.push(PASS);
  }

  make(m) {
    const { b, side } = this;
    const flips = [];
    this.stack.push(m, flips, this.h1, this.h2);
    if (m !== PASS) {
      const me = side + 1;
      const foe = 2 - side;
      for (let i = 0; i < 8; i += 1) {
        const d = DIRS[i];
        let q = m + d;
        while (b[q] === foe) q += d;
        if (b[q] !== me) continue;
        for (q -= d; q !== m; q -= d) flips.push(q);
      }
      for (let i = 0; i < flips.length; i += 1) {
        const q = flips[i];
        b[q] = me;
        this.h1 ^= Z1[0][q] ^ Z1[1][q];
        this.h2 ^= Z2[0][q] ^ Z2[1][q];
      }
      this.put(m, side);
    }
    this.side ^= 1;
    this.h1 ^= SIDE1;
    this.h2 ^= SIDE2;
    return true;
  }

  unmake() {
    this.h2 = this.stack.pop();
    this.h1 = this.stack.pop();
    const flips = this.stack.pop();
    const m = this.stack.pop();
    this.side ^= 1;
    if (m === PASS) return;
    this.b[m] = 0;
    this.empty += 1;
    for (const q of flips) this.b[q] = 2 - this.side;
  }

  inCheck() { return false; }

  drawn() { return false; }

  gain() { return 0; }

  order(m) { return ORDER[m] === 100 ? 100 : ORDER[m] - 200; }

  count() {
    const n = [0, 0];
    for (const c of CELLS) if (this.b[c]) n[this.b[c] - 1] += 1;
    return n;
  }

  /** 둘 곳이 양쪽 다 없을 때의 점수 */
  stuck() {
    const n = this.count();
    return (n[this.side] - n[this.side ^ 1]) * 1000;
  }

  evaluate() {
    if (this.empty === 0) return this.stuck();
    const b = this.b;
    const me = this.side + 1;
    const mob = [0, 0];
    const edge = [0, 0]; // 빈칸과 맞닿은 돌
    const disc = [0, 0];
    for (let i = 0; i < 64; i += 1) {
      const c = CELLS[i];
      const p = b[c];
      if (!p) {
        if (this.canPlay(c, 0)) mob[0] += 1;
        if (this.canPlay(c, 1)) mob[1] += 1;
        continue;
      }
      disc[p - 1] += 1;
      for (let k = 0; k < 8; k += 1) if (b[c + DIRS[k]] === 0) { edge[p - 1] += 1; break; }
    }
    let place = 0;
    for (let k = 0; k < 4; k += 1) {
      const c = CORNERS[k];
      const [a, z, x] = NEAR[k];
      const owner = b[c];
      if (owner) {
        const s = owner === me ? 1 : -1;
        place += s * 420;
        for (const step of [a, z]) for (let q = c + step, n = 0; b[q] === owner && n < 6; q += step, n += 1) place += s * 45;
        continue;
      }
      for (const [step, w] of [[a, 70], [z, 70], [x, 150]]) {
        const p = b[c + step];
        if (p) place += p === me ? -w : w;
      }
    }
    const s = this.side;
    const f = s ^ 1;
    const moves = (110 * (mob[s] - mob[f])) / (mob[s] + mob[f] + 2) * 5;
    const late = this.empty < 14 ? (disc[s] - disc[f]) * 6 : (disc[f] - disc[s]) * 2;
    return Math.round(place + moves + (edge[f] - edge[s]) * 12 + late);
  }

  /* 화면과 대국 진행에서 쓰는 부분 */
  legalMoves() {
    const list = [];
    this.gen(list, false);
    return list;
  }

  legal(m) { return this.legalMoves().includes(m); }

  play(m) {
    this.make(m);
    this.last = m;
    this.flippedNow = [...this.stack[this.stack.length - 3]];
  }

  result() {
    if (this.legalMoves().length) return null;
    const [a, z] = this.count();
    return { winner: a === z ? -1 : a > z ? 0 : 1, note: `${a} : ${z}` };
  }
}
