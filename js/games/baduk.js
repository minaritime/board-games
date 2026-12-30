// 바둑 규칙: 돌과 집을 함께 세는 계가, 덤 7집반, 같은 판 되풀이 금지.
export const PASS = -1;
export const KOMI = 7.5;

export class Baduk {
  constructor({ size = 9 } = {}) {
    this.size = size;
    this.board = new Uint8Array(size * size);
    this.turn = 0;
    this.captured = [0, 0]; // 흑이 잡은 수, 백이 잡은 수
    this.passes = 0;
    this.count = 0;
    this.last = null;
    this.seen = new Set([this.board.join('')]);
    this.final = null;
  }

  neighbors(p) {
    const n = this.size;
    const x = p % n;
    const out = [];
    if (x > 0) out.push(p - 1);
    if (x < n - 1) out.push(p + 1);
    if (p >= n) out.push(p - n);
    if (p < n * (n - 1)) out.push(p + n);
    return out;
  }

  group(board, start) {
    const color = board[start];
    const stones = [start];
    const seen = new Set(stones);
    const libs = new Set();
    for (let i = 0; i < stones.length; i += 1) {
      for (const q of this.neighbors(stones[i])) {
        if (board[q] === color) { if (!seen.has(q)) { seen.add(q); stones.push(q); } } else if (board[q] === 0) libs.add(q);
      }
    }
    return { color, stones, libs };
  }

  /** 두고 난 판과 따낸 돌 수. 둘 수 없으면 null */
  attempt(p) {
    if (!Number.isInteger(p) || p < 0 || p >= this.board.length || this.board[p]) return null;
    const next = this.board.slice();
    next[p] = this.turn + 1;
    const foe = 2 - this.turn;
    let taken = 0;
    for (const q of this.neighbors(p)) {
      if (next[q] !== foe) continue;
      const g = this.group(next, q);
      if (g.libs.size) continue;
      taken += g.stones.length;
      for (const s of g.stones) next[s] = 0;
    }
    if (!taken && !this.group(next, p).libs.size) return null;
    const key = next.join('');
    return this.seen.has(key) ? null : { next, taken, key };
  }

  get needsScore() { return this.passes >= 2 && !this.final; }

  legal(m) {
    if (this.final) return false;
    if (m?.dead) return this.needsScore;
    if (this.passes >= 2) return false;
    return m === PASS || this.attempt(m) !== null;
  }

  play(m) {
    if (m?.dead) { this.finish(m.dead); return; }
    this.count += 1;
    this.last = m;
    if (m === PASS) this.passes += 1;
    else {
      const { next, taken, key } = this.attempt(m);
      this.board = next;
      this.captured[this.turn] += taken;
      this.seen.add(key);
      this.passes = 0;
    }
    this.turn ^= 1;
  }

  /** 죽은 돌을 걷어 내고 집을 센다. */
  finish(dead) {
    const clean = this.board.slice();
    for (const p of dead) clean[p] = 0;
    const owner = new Int8Array(clean.length).fill(-1);
    const done = new Uint8Array(clean.length);
    for (let p = 0; p < clean.length; p += 1) {
      if (clean[p]) { owner[p] = clean[p] - 1; continue; }
      if (done[p]) continue;
      const area = this.group(clean, p);
      const colors = new Set();
      for (const s of area.stones) { done[s] = 1; for (const q of this.neighbors(s)) if (clean[q]) colors.add(clean[q]); }
      if (colors.size === 1) for (const s of area.stones) owner[s] = [...colors][0] - 1;
    }
    let diff = -KOMI;
    for (const o of owner) diff += o === 0 ? 1 : o === 1 ? -1 : 0;
    this.final = { winner: diff > 0 ? 0 : 1, note: `${Math.floor(Math.abs(diff))}집반`, dead: new Set(dead), owner };
  }

  result() { return this.final; }
}
