// 오목 규칙: 15줄, 정확히 다섯이면 승리(여섯 이상은 승리 아님), 쌍삼은 흑만 금지.
export const SIZE = 15;
const STRIDE = 25; // 바깥으로 5칸씩 벽을 둔다.
const PAD = 5;
const WALL = 3;
const DIRS = [1, STRIDE, STRIDE + 1, STRIDE - 1];
const REACH = 5;

export const P = { NONE: 0, TWO: 1, OPEN2: 2, THREE: 3, OPEN3: 4, FOUR: 5, OPEN4: 6, FIVE: 7 };

const OFFSETS = [-5, -4, -3, -2, -1, 1, 2, 3, 4, 5];
const POW = OFFSETS.map((_, i) => 3 ** i);
const TABLE = buildPatternTable();

/** 한 줄(양쪽 5칸, 0 빈칸·1 내 돌·2 막힘)에 돌을 놓았을 때 생기는 모양 표 */
function buildPatternTable() {
  const total = 3 ** 10;
  const digit = (idx, i) => Math.floor(idx / POW[i]) % 3;
  const five = new Uint8Array(total);
  const straight = new Uint8Array(total);
  const fours = new Uint8Array(total);
  const runOf = (idx) => {
    let left = 0;
    let right = 0;
    while (left < REACH && digit(idx, 4 - left) === 1) left += 1;
    while (right < REACH && digit(idx, 5 + right) === 1) right += 1;
    return [left, right];
  };
  for (let idx = 0; idx < total; idx += 1) {
    const [l, r] = runOf(idx);
    five[idx] = l + r + 1 === 5 ? 1 : 0;
  }
  const countNext = (idx, table) => {
    let n = 0;
    for (let i = 0; i < 10; i += 1) if (digit(idx, i) === 0 && table[idx + POW[i]]) n += 1;
    return n;
  };
  for (let idx = 0; idx < total; idx += 1) {
    if (five[idx]) continue;
    fours[idx] = countNext(idx, five);
    const [l, r] = runOf(idx);
    if (l + r + 1 !== 4) continue;
    const a = 4 - l;
    const b = 5 + r;
    straight[idx] = digit(idx, a) === 0 && digit(idx, b) === 0 && five[idx + POW[a]] && five[idx + POW[b]] ? 1 : 0;
  }
  const open3 = new Uint8Array(total);
  const three = new Uint8Array(total);
  for (let idx = 0; idx < total; idx += 1) {
    if (five[idx] || fours[idx]) continue;
    open3[idx] = countNext(idx, straight) ? 1 : 0;
    three[idx] = countNext(idx, fours) ? 1 : 0;
  }
  const out = new Uint8Array(total);
  for (let idx = 0; idx < total; idx += 1) {
    if (five[idx]) out[idx] = P.FIVE;
    else if (fours[idx] >= 2) out[idx] = P.OPEN4;
    else if (fours[idx] === 1) out[idx] = P.FOUR;
    else if (open3[idx]) out[idx] = P.OPEN3;
    else if (three[idx]) out[idx] = P.THREE;
    else if (countNext(idx, open3)) out[idx] = P.OPEN2;
    else if (countNext(idx, three)) out[idx] = P.TWO;
  }
  return out;
}

const VALUE = [0, 2, 9, 11, 34, 42, 160, 400];
export const CELLS = [];
for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) CELLS.push((y + PAD) * STRIDE + x + PAD);
const toCell = (m) => CELLS[m];

export class Omok {
  constructor() {
    this.board = new Uint8Array(STRIDE * STRIDE).fill(WALL);
    for (const c of CELLS) this.board[c] = 0;
    // line[색][방향][칸] = 그 칸에 놓을 때 쓰는 모양 번호
    this.line = [0, 1].map(() => DIRS.map(() => new Uint16Array(STRIDE * STRIDE)));
    this.value = [0, 1].map(() => new Int32Array(STRIDE * STRIDE));
    this.sum = [0, 0];
    this.turn = 0;
    this.count = 0;
    this.last = -1;
    this.winner = null;
    this.initLines();
  }

  initLines() {
    for (const c of CELLS) {
      for (let d = 0; d < 4; d += 1) {
        let idx = 0;
        OFFSETS.forEach((k, i) => {
          const q = c + k * DIRS[d];
          if (q < 0 || q >= this.board.length || this.board[q] === WALL) idx += 2 * POW[i];
        });
        this.line[0][d][c] = idx;
        this.line[1][d][c] = idx;
      }
      for (const s of [0, 1]) {
        this.value[s][c] = this.cellValue(s, c);
        this.sum[s] += this.value[s][c];
      }
    }
  }

  cellValue(side, c) {
    const L = this.line[side];
    return VALUE[TABLE[L[0][c]]] + VALUE[TABLE[L[1][c]]] + VALUE[TABLE[L[2][c]]] + VALUE[TABLE[L[3][c]]];
  }

  pattern(side, dir, c) {
    return TABLE[this.line[side][dir][c]];
  }

  /** 칸의 세기: [가장 센 모양, 넷 이상 개수, 열린 셋 개수]를 한 수로 묶는다. */
  strength(side, c) {
    let best = 0;
    let fours = 0;
    let threes = 0;
    for (let d = 0; d < 4; d += 1) {
      const p = TABLE[this.line[side][d][c]];
      if (p > best) best = p;
      if (p === P.FOUR || p === P.OPEN4) fours += 1;
      else if (p === P.OPEN3) threes += 1;
    }
    return best | (fours << 4) | (threes << 8);
  }

  /** 흑의 쌍삼 자리인가. 백은 금수가 없다. */
  forbidden(side, c) {
    if (side !== 0) return false;
    const s = this.strength(side, c);
    return (s & 15) !== P.FIVE && s >> 8 >= 2;
  }

  /** 돌을 놓거나(sign 1) 되돌린다(sign -1). */
  touch(c, side, sign) {
    if (sign === 1) {
      this.sum[0] -= this.value[0][c];
      this.sum[1] -= this.value[1][c];
      this.board[c] = side + 1;
    }
    for (let d = 0; d < 4; d += 1) {
      const step = DIRS[d];
      for (let i = 0; i < 10; i += 1) {
        const q = c - OFFSETS[i] * step;
        if (q < 0 || q >= 625 || this.board[q] === WALL) continue;
        for (let s = 0; s < 2; s += 1) {
          const arr = this.line[s][d];
          const before = VALUE[TABLE[arr[q]]];
          arr[q] += sign * (s === side ? 1 : 2) * POW[i];
          const diff = VALUE[TABLE[arr[q]]] - before;
          if (diff === 0) continue;
          this.value[s][q] += diff;
          if (this.board[q] === 0) this.sum[s] += diff;
        }
      }
    }
    if (sign === -1) {
      this.board[c] = 0;
      this.sum[0] += this.value[0][c];
      this.sum[1] += this.value[1][c];
    }
  }

  legal(move) {
    const c = toCell(move);
    return this.winner === null && c !== undefined && this.board[c] === 0 && !this.forbidden(this.turn, c);
  }

  play(move) {
    const c = toCell(move);
    if ((this.strength(this.turn, c) & 15) === P.FIVE) this.winner = this.turn;
    this.touch(c, this.turn, 1);
    this.last = move;
    this.count += 1;
    this.turn ^= 1;
    if (this.winner === null && !CELLS.some((q) => this.board[q] === 0 && !this.forbidden(this.turn, q))) this.winner = -1;
  }

  at(move) {
    return this.board[toCell(move)] - 1;
  }

  forbiddenMoves() {
    if (this.winner !== null) return [];
    return CELLS.flatMap((c, m) => (this.board[c] === 0 && this.forbidden(this.turn, c) ? [m] : []));
  }

  /** 이긴 다섯 돌의 자리 */
  winningLine() {
    if (this.winner === null || this.winner < 0) return [];
    const c = toCell(this.last);
    const color = this.winner + 1;
    for (const step of DIRS) {
      const run = [c];
      for (let q = c + step; this.board[q] === color; q += step) run.push(q);
      for (let q = c - step; this.board[q] === color; q -= step) run.push(q);
      if (run.length === 5) return run.map((q) => CELLS.indexOf(q));
    }
    return [];
  }

  result() {
    return this.winner === null ? null : { winner: this.winner };
  }
}
