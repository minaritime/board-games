// 체스 규칙(0x88 판)과 형세 평가
export const EMPTY = 0;
export const [PAWN, KNIGHT, BISHOP, ROOK, QUEEN, KING] = [1, 2, 3, 4, 5, 6];
const BLACK = 8;
// 수: from(7) | to(7)<<7 | 승격(3)<<14 | 종류(2)<<17   종류 1=앙파상 2=캐슬링 3=두 칸
const KNIGHT_STEPS = [33, 31, 18, 14, -33, -31, -18, -14];
const KING_STEPS = [1, -1, 16, -16, 17, 15, -17, -15];
const BISHOP_STEPS = [17, 15, -17, -15];
const ROOK_STEPS = [1, -1, 16, -16];
const START = [ROOK, KNIGHT, BISHOP, QUEEN, KING, BISHOP, KNIGHT, ROOK];
const PIECE_LETTER = { p: 1, n: 2, b: 3, r: 4, q: 5, k: 6 };

const rnd32 = () => (Math.random() * 4294967296) | 0;
const Z1 = Int32Array.from({ length: 16 * 128 }, rnd32);
const Z2 = Int32Array.from({ length: 16 * 128 }, rnd32);
const ZS1 = Int32Array.from({ length: 160 }, rnd32); // 차례 0, 캐슬링 1~16, 앙파상 32~
const ZS2 = Int32Array.from({ length: 160 }, rnd32);

export const VALUE = [0, 100, 320, 330, 500, 950, 0];
// 백 기준, 첫 줄이 8랭크
const T = {
  [PAWN]: [0, 0, 0, 0, 0, 0, 0, 0, 50, 50, 50, 50, 50, 50, 50, 50, 10, 10, 20, 30, 30, 20, 10, 10, 5, 5, 10, 25, 25, 10, 5, 5, 0, 0, 0, 22, 22, 0, 0, 0, 5, -5, -10, 0, 0, -10, -5, 5, 5, 10, 10, -22, -22, 10, 10, 5, 0, 0, 0, 0, 0, 0, 0, 0],
  [KNIGHT]: [-50, -40, -30, -30, -30, -30, -40, -50, -40, -20, 0, 0, 0, 0, -20, -40, -30, 0, 10, 15, 15, 10, 0, -30, -30, 5, 15, 20, 20, 15, 5, -30, -30, 0, 15, 20, 20, 15, 0, -30, -30, 5, 10, 15, 15, 10, 5, -30, -40, -20, 0, 5, 5, 0, -20, -40, -50, -40, -30, -30, -30, -30, -40, -50],
  [BISHOP]: [-20, -10, -10, -10, -10, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 10, 10, 5, 0, -10, -10, 5, 5, 10, 10, 5, 5, -10, -10, 0, 10, 10, 10, 10, 0, -10, -10, 10, 10, 10, 10, 10, 10, -10, -10, 5, 0, 0, 0, 0, 5, -10, -20, -10, -10, -10, -10, -10, -10, -20],
  [ROOK]: [0, 0, 0, 0, 0, 0, 0, 0, 5, 10, 10, 10, 10, 10, 10, 5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, -5, 0, 0, 0, 0, 0, 0, -5, 0, 0, 0, 5, 5, 0, 0, 0],
  [QUEEN]: [-20, -10, -10, -5, -5, -10, -10, -20, -10, 0, 0, 0, 0, 0, 0, -10, -10, 0, 5, 5, 5, 5, 0, -10, -5, 0, 5, 5, 5, 5, 0, -5, 0, 0, 5, 5, 5, 5, 0, -5, -10, 5, 5, 5, 5, 5, 0, -10, -10, 0, 5, 0, 0, 0, 0, -10, -20, -10, -10, -5, -5, -10, -10, -20],
  [KING]: [-30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -30, -40, -40, -50, -50, -40, -40, -30, -20, -30, -30, -40, -40, -30, -30, -20, -10, -20, -20, -20, -20, -20, -20, -10, 20, 20, 0, 0, 0, 0, 20, 20, 20, 30, 10, 0, 0, 10, 30, 20],
};
const KING_END = [-50, -40, -30, -20, -20, -30, -40, -50, -30, -20, -10, 0, 0, -10, -20, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 30, 40, 40, 30, -10, -30, -30, -10, 20, 30, 30, 20, -10, -30, -30, -30, 0, 0, 0, 0, -30, -30, -50, -30, -30, -30, -30, -30, -30, -50];
const PASSED = [0, 5, 10, 20, 38, 65, 110, 0];

// PST[말(색 포함)][칸] = 말 값 + 자리 값 (끝판용은 PST_END)
const PST = Array.from({ length: 16 }, () => new Int16Array(128));
const PST_END = Array.from({ length: 16 }, () => new Int16Array(128));
for (let type = PAWN; type <= KING; type += 1) {
  for (let r = 0; r < 8; r += 1) {
    for (let f = 0; f < 8; f += 1) {
      const white = (7 - r) * 8 + f;
      const black = r * 8 + f;
      const sq = r * 16 + f;
      PST[type][sq] = VALUE[type] + T[type][white];
      PST[type | BLACK][sq] = VALUE[type] + T[type][black];
      const end = type === KING ? KING_END : T[type];
      PST_END[type][sq] = VALUE[type] + end[white] + (type === PAWN ? r * 6 : 0);
      PST_END[type | BLACK][sq] = VALUE[type] + end[black] + (type === PAWN ? (7 - r) * 6 : 0);
    }
  }
}
const PHASE = [0, 0, 1, 1, 2, 4, 0];
const CASTLE_MASK = new Uint8Array(128).fill(15);
CASTLE_MASK[0] = 13; CASTLE_MASK[7] = 14; CASTLE_MASK[4] = 12;
CASTLE_MASK[112] = 7; CASTLE_MASK[119] = 11; CASTLE_MASK[116] = 3;

export const from = (m) => m & 127;
export const to = (m) => (m >> 7) & 127;
export const promo = (m) => (m >> 14) & 7;
const kind = (m) => (m >> 17) & 3;

export class Chess {
  constructor(config = {}) {
    this.b = new Uint8Array(128);
    this.side = 0;
    this.castle = 15; // 1=백 킹쪽 2=백 퀸쪽 4=흑 킹쪽 8=흑 퀸쪽
    this.ep = 0;
    this.half = 0;
    this.kings = [4, 116];
    this.stack = [];
    this.keys = [];
    this.last = null;
    if (config.fen) this.loadFen(config.fen);
    else START.forEach((t, f) => {
      this.b[f] = t;
      this.b[16 + f] = PAWN;
      this.b[96 + f] = PAWN | BLACK;
      this.b[112 + f] = t | BLACK;
    });
    this.h1 = 0;
    this.h2 = 0;
    for (let sq = 0; sq < 128; sq += 1) if (this.b[sq]) this.toggle(this.b[sq], sq);
    this.toggleState();
  }

  loadFen(fen) {
    const [rows, side, castle, ep] = fen.split(' ');
    rows.split('/').forEach((row, i) => {
      let f = 0;
      for (const ch of row) {
        if (/\d/.test(ch)) { f += Number(ch); continue; }
        const sq = (7 - i) * 16 + f;
        const t = PIECE_LETTER[ch.toLowerCase()];
        const isBlack = ch === ch.toLowerCase();
        this.b[sq] = t | (isBlack ? BLACK : 0);
        if (t === KING) this.kings[isBlack ? 1 : 0] = sq;
        f += 1;
      }
    });
    this.side = side === 'b' ? 1 : 0;
    this.castle = [...'KQkq'].reduce((acc, ch, i) => acc | (castle.includes(ch) ? 1 << i : 0), 0);
    this.ep = ep && ep !== '-' ? (Number(ep[1]) - 1) * 16 + ep.charCodeAt(0) - 97 : 0;
  }

  get turn() { return this.side; }

  toggle(p, sq) { const i = p * 128 + sq; this.h1 ^= Z1[i]; this.h2 ^= Z2[i]; }

  toggleState() {
    this.h1 ^= ZS1[1 + this.castle] ^ ZS1[32 + this.ep];
    this.h2 ^= ZS2[1 + this.castle] ^ ZS2[32 + this.ep];
  }

  attacked(sq, by) {
    const b = this.b;
    const c = by ? BLACK : 0;
    const d = by ? 16 : -16; // 공격하는 폰이 서 있는 쪽
    if (!((sq + d + 1) & 0x88) && b[sq + d + 1] === (PAWN | c)) return true;
    if (!((sq + d - 1) & 0x88) && b[sq + d - 1] === (PAWN | c)) return true;
    for (let i = 0; i < 8; i += 1) {
      const n = sq + KNIGHT_STEPS[i];
      if (!(n & 0x88) && b[n] === (KNIGHT | c)) return true;
      const k = sq + KING_STEPS[i];
      if (!(k & 0x88) && b[k] === (KING | c)) return true;
    }
    for (let i = 0; i < 4; i += 1) {
      for (let q = sq + ROOK_STEPS[i]; !(q & 0x88); q += ROOK_STEPS[i]) {
        const p = b[q];
        if (!p) continue;
        if (p === (ROOK | c) || p === (QUEEN | c)) return true;
        break;
      }
      for (let q = sq + BISHOP_STEPS[i]; !(q & 0x88); q += BISHOP_STEPS[i]) {
        const p = b[q];
        if (!p) continue;
        if (p === (BISHOP | c) || p === (QUEEN | c)) return true;
        break;
      }
    }
    return false;
  }

  inCheck() { return this.attacked(this.kings[this.side], this.side ^ 1); }

  gen(list, onlyCaptures) {
    const b = this.b;
    const mine = this.side ? BLACK : 0;
    for (let sq = 0; sq < 120; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p || (p & BLACK) !== mine) continue;
      const t = p & 7;
      if (t === PAWN) this.genPawn(list, sq, onlyCaptures);
      else if (t === KNIGHT) this.genStep(list, sq, KNIGHT_STEPS, onlyCaptures, mine);
      else if (t === KING) {
        this.genStep(list, sq, KING_STEPS, onlyCaptures, mine);
        if (!onlyCaptures) this.genCastle(list, sq);
      } else {
        if (t !== ROOK) this.genSlide(list, sq, BISHOP_STEPS, onlyCaptures, mine);
        if (t !== BISHOP) this.genSlide(list, sq, ROOK_STEPS, onlyCaptures, mine);
      }
    }
  }

  genStep(list, sq, steps, onlyCaptures, mine) {
    for (let i = 0; i < 8; i += 1) {
      const q = sq + steps[i];
      if (q & 0x88) continue;
      const p = this.b[q];
      if (p ? (p & BLACK) !== mine : !onlyCaptures) list.push(sq | (q << 7));
    }
  }

  genSlide(list, sq, steps, onlyCaptures, mine) {
    for (let i = 0; i < 4; i += 1) {
      for (let q = sq + steps[i]; !(q & 0x88); q += steps[i]) {
        const p = this.b[q];
        if (!p) { if (!onlyCaptures) list.push(sq | (q << 7)); continue; }
        if ((p & BLACK) !== mine) list.push(sq | (q << 7));
        break;
      }
    }
  }

  genPawn(list, sq, onlyCaptures) {
    const b = this.b;
    const dir = this.side ? -16 : 16;
    const lastRank = this.side ? 0 : 7;
    const push = (q, flag) => {
      const m = sq | (q << 7);
      if (q >> 4 === lastRank) for (const t of [QUEEN, KNIGHT, ROOK, BISHOP]) list.push(m | (t << 14));
      else list.push(m | (flag << 17));
    };
    const one = sq + dir;
    if (!b[one] && (!onlyCaptures || one >> 4 === lastRank)) {
      push(one, 0);
      if (!onlyCaptures && sq >> 4 === (this.side ? 6 : 1) && !b[one + dir]) push(one + dir, 3);
    }
    for (const q of [one - 1, one + 1]) {
      if (q & 0x88) continue;
      if (b[q]) { if (!!(b[q] & BLACK) !== !!this.side) push(q, 0); }
      else if (this.ep && q === this.ep) push(q, 1);
    }
  }

  genCastle(list, sq) {
    const foe = this.side ^ 1;
    const right = this.side ? this.castle >> 2 : this.castle & 3;
    if (!right || this.attacked(sq, foe)) return;
    const b = this.b;
    if (right & 1 && !b[sq + 1] && !b[sq + 2] && !this.attacked(sq + 1, foe)) list.push(sq | ((sq + 2) << 7) | (2 << 17));
    if (right & 2 && !b[sq - 1] && !b[sq - 2] && !b[sq - 3] && !this.attacked(sq - 1, foe)) list.push(sq | ((sq - 2) << 7) | (2 << 17));
  }

  make(m) {
    const b = this.b;
    const f = from(m);
    const t = to(m);
    const k = kind(m);
    const p = b[f];
    const capSq = k === 1 ? t + (this.side ? 16 : -16) : t;
    const cap = b[capSq];
    this.stack.push(m, cap, this.castle, this.ep, this.half, this.h1, this.h2);
    this.keys.push(this.h1);
    this.toggleState();
    this.toggle(p, f);
    b[f] = 0;
    if (cap) { this.toggle(cap, capSq); b[capSq] = 0; }
    const placed = promo(m) ? promo(m) | (p & BLACK) : p;
    b[t] = placed;
    this.toggle(placed, t);
    if (k === 2) this.moveRook(f, t, 1);
    if ((p & 7) === KING) this.kings[this.side] = t;
    this.castle &= CASTLE_MASK[f] & CASTLE_MASK[t];
    this.ep = k === 3 ? (f + t) >> 1 : 0;
    this.half = cap || (p & 7) === PAWN ? 0 : this.half + 1;
    this.toggleState();
    this.h1 ^= ZS1[0];
    this.h2 ^= ZS2[0];
    this.side ^= 1;
    if (this.attacked(this.kings[this.side ^ 1], this.side)) { this.unmake(); return false; }
    return true;
  }

  moveRook(f, t, sign) {
    const corner = t > f ? f + 3 : f - 4;
    const inner = (f + t) >> 1;
    const [a, z] = sign === 1 ? [corner, inner] : [inner, corner];
    const r = this.b[a];
    this.b[a] = 0;
    this.b[z] = r;
    if (sign === 1) { this.toggle(r, corner); this.toggle(r, inner); }
  }

  unmake() {
    const s = this.stack;
    this.h2 = s.pop(); this.h1 = s.pop(); this.half = s.pop(); this.ep = s.pop(); this.castle = s.pop();
    const cap = s.pop();
    const m = s.pop();
    this.keys.pop();
    this.side ^= 1;
    const f = from(m);
    const t = to(m);
    const k = kind(m);
    let p = this.b[t];
    if (promo(m)) p = PAWN | (p & BLACK);
    this.b[t] = 0;
    this.b[f] = p;
    if (cap) this.b[k === 1 ? t + (this.side ? 16 : -16) : t] = cap;
    if (k === 2) this.moveRook(f, t, -1);
    if ((p & 7) === KING) this.kings[this.side] = f;
  }

  makeNull() {
    this.stack.push(this.ep, this.h1, this.h2);
    this.keys.push(this.h1);
    this.toggleState();
    this.ep = 0;
    this.toggleState();
    this.h1 ^= ZS1[0];
    this.h2 ^= ZS2[0];
    this.side ^= 1;
  }

  unmakeNull() {
    this.side ^= 1;
    this.keys.pop();
    this.h2 = this.stack.pop(); this.h1 = this.stack.pop(); this.ep = this.stack.pop();
  }

  canNull() {
    const mine = this.side ? BLACK : 0;
    for (let sq = 0; sq < 120; sq += 1) {
      if (sq & 0x88) continue;
      const p = this.b[sq];
      if (p && (p & BLACK) === mine && (p & 7) > PAWN && (p & 7) < KING) return true;
    }
    return false;
  }

  gain(m) { return VALUE[this.b[to(m)] & 7] + (promo(m) ? VALUE[promo(m)] : 0) + (kind(m) === 1 ? 100 : 0); }

  order(m) {
    const cap = this.b[to(m)] & 7;
    if (cap) return VALUE[cap] * 10 - VALUE[this.b[from(m)] & 7] + 10000;
    if (promo(m)) return VALUE[promo(m)] * 10;
    return kind(m) === 1 ? 900 : 0;
  }

  repeats() {
    let n = 0;
    for (let i = this.keys.length - 2; i >= 0 && i >= this.keys.length - this.half; i -= 2) if (this.keys[i] === this.h1) n += 1;
    return n;
  }

  drawn() { return this.half >= 100 || this.repeats() > 0 || this.poor(); }

  stuck(check, ply) { return check ? -(100000 - ply) : 0; }

  /** 어느 쪽도 외통을 만들 수 없는 기물 구성 */
  poor() {
    let minor = 0;
    for (let sq = 0; sq < 120; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const t = this.b[sq] & 7;
      if (!t || t === KING) continue;
      if (t !== KNIGHT && t !== BISHOP) return false;
      minor += 1;
      if (minor > 1) return false;
    }
    return true;
  }

  evaluate() {
    const b = this.b;
    let mg = 0;
    let eg = 0;
    let phase = 0;
    const files = [new Uint8Array(10), new Uint8Array(10)];
    const pawns = [];
    const bishops = [0, 0];
    for (let sq = 0; sq < 120; sq += 1) {
      if (sq & 0x88) { sq += 7; continue; }
      const p = b[sq];
      if (!p) continue;
      const c = p >> 3;
      const t = p & 7;
      const sign = c ? -1 : 1;
      mg += sign * PST[p][sq];
      eg += sign * PST_END[p][sq];
      phase += PHASE[t];
      if (t === PAWN) {
        files[c][(sq & 7) + 1] += 1;
        pawns.push(sq);
      } else if (t === BISHOP || t === ROOK || t === QUEEN) {
        if (t === BISHOP) bishops[c] += 1;
        const n = this.mobility(sq, t);
        const w = t === QUEEN ? 1 : t === ROOK ? 3 : 4;
        mg += sign * w * n;
        eg += sign * (w + 1) * n;
      }
    }
    for (const c of [0, 1]) if (bishops[c] >= 2) { mg += c ? -25 : 25; eg += c ? -45 : 45; }
    // 뒤쪽 폰이 길을 막는지 보려면 상대 폰의 가장 뒤 줄이 필요하다.
    const rear = [new Int8Array(10).fill(-1), new Int8Array(10).fill(8)];
    for (const sq of pawns) {
      const f = (sq & 7) + 1;
      const r = sq >> 4;
      if (b[sq] >> 3) { if (r > rear[0][f]) rear[0][f] = r; } else if (r < rear[1][f]) rear[1][f] = r;
    }
    for (const sq of pawns) {
      const c = b[sq] >> 3;
      const sign = c ? -1 : 1;
      const f = (sq & 7) + 1;
      const r = sq >> 4;
      if (files[c][f] > 1) { mg -= sign * 6; eg -= sign * 10; }
      if (!files[c][f - 1] && !files[c][f + 1]) { mg -= sign * 12; eg -= sign * 12; }
      const isPassed = c === 0
        ? rear[0][f] <= r && rear[0][f - 1] <= r && rear[0][f + 1] <= r
        : rear[1][f] >= r && rear[1][f - 1] >= r && rear[1][f + 1] >= r;
      if (isPassed) { const v = PASSED[c ? 7 - r : r]; mg += sign * v * 0.5; eg += sign * v; }
    }
    for (const c of [0, 1]) {
      const sign = c ? -1 : 1;
      const k = this.kings[c];
      const kf = (k & 7) + 1;
      for (let f = Math.max(1, kf - 1); f <= Math.min(8, kf + 1); f += 1) if (!files[c][f]) mg -= sign * 18;
    }
    const w = Math.min(24, phase);
    const v = Math.round((mg * w + eg * (24 - w)) / 24);
    return (this.side ? -v : v) + 8;
  }

  mobility(sq, t) {
    let n = 0;
    const run = (steps) => {
      for (let i = 0; i < 4; i += 1) for (let q = sq + steps[i]; !(q & 0x88); q += steps[i]) { n += 1; if (this.b[q]) break; }
    };
    if (t !== ROOK) run(BISHOP_STEPS);
    if (t !== BISHOP) run(ROOK_STEPS);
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
    this.last = { from: from(m), to: to(m) };
    this.make(m);
  }

  result() {
    if (!this.legalMoves().length) return this.inCheck() ? { winner: this.side ^ 1 } : { winner: -1 };
    if (this.half >= 100 || this.repeats() >= 2 || this.poor()) return { winner: -1 };
    return null;
  }
}
