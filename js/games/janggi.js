// 장기 규칙. 초(0)가 아래, 한(1)이 위. 가로 9 세로 10.
export const [CHA, PO, MA, SANG, SA, JOL, KING] = [1, 2, 3, 4, 5, 6, 7];
const HAN = 8;
const W = 11; // 테두리 한 칸
const WALL = 255;
export const PASS = 1 << 16; // 한 수 쉼
const ORTHO = [1, -1, W, -W];
const POINT = [0, 13, 7, 5, 3, 3, 2, 0];
const HAN_BONUS = 1.5;
const MOVE_LIMIT = 200;
export const VALUE = [0, 1300, 720, 480, 300, 300, 190, 0];

export const cell = (x, y) => (y + 1) * W + x + 1;
export const xy = (c) => ({ x: (c % W) - 1, y: Math.floor(c / W) - 1 });
export const from = (m) => m & 255;
export const to = (m) => (m >> 8) & 255;

export const SETUPS = {
  inner: [MA, SANG, SANG, MA],
  outer: [SANG, MA, MA, SANG],
  left: [SANG, MA, SANG, MA],
  right: [MA, SANG, MA, SANG],
};

const inPalace = new Uint8Array(W * 12);
const DIAG = Array.from({ length: W * 12 }, () => []); // 궁 대각선으로 이어진 칸
for (const top of [0, 7]) {
  const mid = cell(4, top + 1);
  for (let y = top; y < top + 3; y += 1) for (let x = 3; x < 6; x += 1) inPalace[cell(x, y)] = 1;
  for (const [x, y] of [[3, top], [5, top], [3, top + 2], [5, top + 2]]) { DIAG[cell(x, y)] = [mid]; DIAG[mid].push(cell(x, y)); }
}
// 마: 막는 칸 하나, 상: 막는 칸 둘
const MA_STEPS = [];
const SANG_STEPS = [];
for (const o of ORTHO) {
  const sides = Math.abs(o) === 1 ? [W, -W] : [1, -1];
  for (const s of sides) {
    MA_STEPS.push([o, o + o + s]);
    SANG_STEPS.push([o, o + o + s, o + o + s + o + s]);
  }
}

const rnd32 = () => (Math.random() * 4294967296) | 0;
const Z1 = Int32Array.from({ length: 16 * 132 }, rnd32);
const Z2 = Int32Array.from({ length: 16 * 132 }, rnd32);
const SIDE1 = rnd32();
const SIDE2 = rnd32();
const PST = buildPst();

function buildPst() {
  const t = Array.from({ length: 16 }, () => new Int16Array(132));
  for (let y = 0; y < 10; y += 1) {
    for (let x = 0; x < 9; x += 1) {
      const center = 4 - Math.abs(4 - x);
      const ahead = 9 - y; // 초가 앞으로 나간 정도
      const bonus = [0,
        ahead > 0 ? 6 : 0,
        ahead <= 3 && x === 4 ? 24 : 0,
        Math.min(ahead, 6) * 5 + center * 5 - (x === 0 || x === 8 ? 12 : 0),
        Math.min(ahead, 5) * 5 + center * 4 - (x === 0 || x === 8 ? 10 : 0),
        ahead <= 1 && x === 4 ? 10 : 0,
        center * 6 + (ahead >= 4 && ahead <= 7 ? (ahead - 3) * 9 : 0) - (ahead === 9 ? 40 : 0),
        ahead === 0 ? 34 - Math.abs(4 - x) * 4 : ahead === 1 ? 14 : -20,
      ];
      for (let p = CHA; p <= KING; p += 1) {
        t[p][cell(x, y)] = VALUE[p] + bonus[p];
        t[p | HAN][cell(x, 9 - y)] = VALUE[p] + bonus[p];
      }
    }
  }
  return t;
}

export class Janggi {
  constructor({ cho = 'inner', han = 'inner' } = {}) {
    this.b = new Uint8Array(W * 12).fill(WALL);
    for (let y = 0; y < 10; y += 1) for (let x = 0; x < 9; x += 1) this.b[cell(x, y)] = 0;
    this.side = 0;
    this.kings = [cell(4, 8), cell(4, 1)];
    this.stack = [];
    this.keys = [];
    this.facings = [];
    this.passes = 0;
    this.last = null;
    this.placeSide(0, SETUPS[cho]);
    // 한은 맞은편에 앉으므로 그쪽에서 본 왼쪽이 화면 오른쪽이다.
    this.placeSide(1, [...SETUPS[han]].reverse());
    this.h1 = 0;
    this.h2 = 0;
    for (let c = 0; c < this.b.length; c += 1) if (this.b[c] && this.b[c] !== WALL) this.toggle(this.b[c], c);
  }

  placeSide(side, four) {
    const put = (x, y, t) => { this.b[cell(x, side ? 9 - y : y)] = t | (side ? HAN : 0); };
    [CHA, four[0], four[1], SA, 0, SA, four[2], four[3], CHA].forEach((t, x) => { if (t) put(x, 9, t); });
    put(4, 8, KING);
    put(1, 7, PO);
    put(7, 7, PO);
    for (let x = 0; x < 9; x += 2) put(x, 6, JOL);
  }

  get turn() { return this.side; }

  toggle(p, c) { const i = p * 132 + c; this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; }

  gen(list, onlyCaptures) {
    const mine = this.side ? HAN : 0;
    for (let c = 12; c < 120; c += 1) {
      const p = this.b[c];
      if (!p || p === WALL || (p & HAN) !== mine) continue;
      this.genPiece(list, c, p & 7, mine, onlyCaptures);
    }
    if (!onlyCaptures) list.push(PASS);
  }

  genPiece(list, c, t, mine, onlyCaptures) {
    const b = this.b;
    const add = (q) => {
      const p = b[q];
      if (p === WALL) return;
      if (p ? (p & HAN) !== mine : !onlyCaptures) list.push(c | (q << 8));
    };
    if (t === CHA) this.genCha(list, c, mine, onlyCaptures, add);
    else if (t === PO) this.genPo(c, mine, add);
    else if (t === MA) { for (const [a, z] of MA_STEPS) if (b[c + a] === 0) add(c + z); }
    else if (t === SANG) { for (const [a, m, z] of SANG_STEPS) if (b[c + a] === 0 && b[c + m] === 0) add(c + z); }
    else if (t === JOL) {
      const fwd = mine ? W : -W;
      add(c + 1); add(c - 1); add(c + fwd);
      for (const q of DIAG[c]) if (mine ? q > c : q < c) add(q);
    } else {
      for (const o of ORTHO) if (inPalace[c + o]) add(c + o);
      for (const q of DIAG[c]) add(q);
    }
  }

  genCha(list, c, mine, onlyCaptures, add) {
    const b = this.b;
    for (const o of ORTHO) for (let q = c + o; b[q] !== WALL; q += o) { add(q); if (b[q]) break; }
    for (const q of DIAG[c]) {
      add(q);
      const far = 2 * q - c;
      if (b[q] === 0 && inPalace[far] && DIAG[q].includes(far)) add(far);
    }
  }

  genPo(c, mine, add) {
    const b = this.b;
    for (const o of ORTHO) {
      let q = c + o;
      while (b[q] === 0) q += o;
      if (b[q] === WALL || (b[q] & 7) === PO) continue;
      for (q += o; b[q] !== WALL; q += o) { if ((b[q] & 7) !== PO || !b[q]) add(q); if (b[q]) break; }
    }
    if (DIAG[c].length !== 1) return;
    const mid = DIAG[c][0];
    const far = 2 * mid - c;
    if (b[mid] && (b[mid] & 7) !== PO && (b[far] & 7) !== PO) add(far);
  }

  /** side 의 왕이 장군인가 */
  checked(side) {
    const b = this.b;
    const k = this.kings[side];
    const foe = side ? 0 : HAN;
    for (const o of ORTHO) {
      let q = k + o;
      while (b[q] === 0) q += o;
      if (b[q] === WALL) continue;
      if (b[q] === (CHA | foe)) return true;
      if ((b[q] & 7) === PO) continue;
      q += o;
      while (b[q] === 0) q += o;
      if (b[q] === (PO | foe)) return true;
    }
    for (const q of DIAG[k]) {
      if (b[q] === (CHA | foe)) return true;
      if (b[q] === (JOL | foe) && (foe ? k > q : k < q)) return true;
      const far = 2 * q - k;
      if (!DIAG[q].includes(far)) continue;
      if (b[q] === 0 && b[far] === (CHA | foe)) return true;
      if (b[q] && (b[q] & 7) !== PO && b[far] === (PO | foe)) return true;
    }
    const back = foe ? -W : W; // 상대 졸이 서 있는 쪽
    if (b[k + 1] === (JOL | foe) || b[k - 1] === (JOL | foe) || b[k + back] === (JOL | foe)) return true;
    for (const [a, z] of MA_STEPS) if (b[k + z] === (MA | foe) && b[k + z - a] === 0) return true;
    for (const [a, m, z] of SANG_STEPS) if (b[k + z] === (SANG | foe) && b[k + z - a] === 0 && b[k + z - m] === 0) return true;
    return false;
  }

  inCheck() { return this.checked(this.side); }

  /** 두 왕이 사이에 아무것도 없이 마주 보는가 */
  facing() {
    const [cho, han] = this.kings;
    if ((cho - han) % W !== 0) return false;
    for (let q = han + W; q < cho; q += W) if (this.b[q]) return false;
    return true;
  }

  make(m) {
    this.keys.push(this.h1);
    this.facings.push(this.facing());
    this.stack.push(this.h1, this.h2, this.passes);
    let cap = 0;
    if (m === PASS) this.passes += 1;
    else {
      const f = from(m);
      const t = to(m);
      const p = this.b[f];
      cap = this.b[t];
      this.toggle(p, f);
      if (cap) this.toggle(cap, t);
      this.toggle(p, t);
      this.b[f] = 0;
      this.b[t] = p;
      if ((p & 7) === KING) this.kings[this.side] = t;
      this.passes = 0;
    }
    this.stack.push(cap, m);
    this.side ^= 1;
    this.h1 ^= SIDE1;
    this.h2 ^= SIDE2;
    if (this.checked(this.side ^ 1)) { this.unmake(); return false; }
    return true;
  }

  unmake() {
    const m = this.stack.pop();
    const cap = this.stack.pop();
    this.passes = this.stack.pop();
    this.h2 = this.stack.pop();
    this.h1 = this.stack.pop();
    this.keys.pop();
    this.facings.pop();
    this.side ^= 1;
    if (m === PASS) return;
    const p = this.b[to(m)];
    this.b[from(m)] = p;
    this.b[to(m)] = cap;
    if ((p & 7) === KING) this.kings[this.side] = from(m);
  }

  makeNull() { this.make(PASS); }

  unmakeNull() { this.unmake(); }

  canNull() { return this.passes === 0; }

  gain(m) { return m === PASS ? 0 : VALUE[this.b[to(m)] & 7]; }

  order(m) {
    if (m === PASS) return -1;
    const cap = this.b[to(m)];
    return cap ? VALUE[cap & 7] * 10 - VALUE[this.b[from(m)] & 7] + 15000 : 0;
  }

  repeats() {
    let n = 0;
    for (let i = this.keys.length - 2; i >= 0; i -= 2) if (this.keys[i] === this.h1) n += 1;
    return n;
  }

  /** 빅장을 받고도 풀지 않았는가 */
  stoodFacing() { return this.facings.length > 0 && this.facings[this.facings.length - 1] && this.facing(); }

  drawn() { return this.repeats() > 0 || this.stoodFacing(); }

  stuck(check, ply) { return check ? -(100000 - ply) : 0; }

  evaluate() {
    const b = this.b;
    let v = 0;
    for (let c = 12; c < 120; c += 1) {
      const p = b[c];
      if (!p || p === WALL) continue;
      let s = PST[p][c];
      const t = p & 7;
      if (t === CHA) s += this.reach(c) * 5;
      else if (t === MA) { for (const [a] of MA_STEPS) if (b[c + a] === 0) s += 3; }
      else if (t === SA) s += inPalace[c] && Math.abs(c - this.kings[p >> 3]) <= W + 1 ? 12 : 0;
      else if (t === JOL && ((b[c + 1] === p) || (b[c - 1] === p))) s += 14;
      v += p & HAN ? -s : s;
    }
    return (this.side ? -v : v) + 6;
  }

  reach(c) {
    let n = 0;
    for (const o of ORTHO) for (let q = c + o; this.b[q] !== WALL; q += o) { n += 1; if (this.b[q]) break; }
    return n;
  }

  /* 화면과 대국 진행에서 쓰는 부분 */
  legalMoves() {
    const list = [];
    this.gen(list, false);
    return list.filter((m) => { const ok = this.make(m); if (ok) this.unmake(); return ok; });
  }

  legal(m) { return this.legalMoves().includes(m); }

  play(m) {
    this.last = m === PASS ? { pass: true } : { from: from(m), to: to(m) };
    this.make(m);
  }

  points() {
    const total = [0, HAN_BONUS];
    for (const p of this.b) if (p && p !== WALL) total[p >> 3] += POINT[p & 7];
    return total;
  }

  result() {
    if (this.inCheck() && !this.legalMoves().length) return { winner: this.side ^ 1 };
    if (this.stoodFacing() || this.repeats() >= 2) return { winner: -1 };
    if (this.passes >= 2 || this.keys.length >= MOVE_LIMIT) {
      const [cho, han] = this.points();
      return { winner: cho > han ? 0 : 1, note: `${cho} : ${han}` };
    }
    return null;
  }
}
