// 바둑 봇이 쓰는 빠른 판. 활로는 (개수, 합, 제곱합)만 들고 다녀 단수를 바로 알아낸다.
const WALL = 3;

export class GoBoard {
  constructor(size) {
    this.n = size;
    this.w = size + 2;
    this.area = this.w * this.w;
    this.color = new Uint8Array(this.area).fill(WALL);
    this.head = new Int16Array(this.area);
    this.next = new Int16Array(this.area);
    this.lc = new Int32Array(this.area);
    this.ls = new Int32Array(this.area);
    this.lq = new Int32Array(this.area);
    this.size = new Int16Array(this.area);
    this.empties = new Int16Array(size * size);
    this.where = new Int16Array(this.area).fill(-1);
    this.ne = 0;
    this.ko = 0;
    this.side = 1;
    this.last = 0;
    this.last2 = 0;
    const w = this.w;
    this.d4 = [1, -1, w, -w];
    this.d8 = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1];
    this.dg = [w + 1, w - 1, -w + 1, -w - 1];
    for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) this.free(this.pt(x, y));
  }

  pt(x, y) { return (y + 1) * this.w + x + 1; }

  toIndex(p) { return (Math.floor(p / this.w) - 1) * this.n + (p % this.w) - 1; }

  free(p) { this.color[p] = 0; this.where[p] = this.ne; this.empties[this.ne] = p; this.ne += 1; }

  static from(game) {
    const g = new GoBoard(game.size);
    game.board.forEach((c, i) => { if (c) g.play(g.pt(i % game.size, Math.floor(i / game.size)), c); });
    g.ko = 0;
    g.side = game.turn + 1;
    const at = (m) => (m === null || m < 0 ? 0 : g.pt(m % game.size, Math.floor(m / game.size)));
    g.last = at(game.last);
    g.last2 = 0;
    // 규칙상 바로 되딸 수 없는 패 자리를 찾는다.
    if (g.last) for (const d of g.d4) { const q = g.last + d; if (g.color[q] === 0 && g.legal(q, g.side) && !game.legal(g.toIndex(q))) g.ko = q; }
    return g;
  }

  copyFrom(o) {
    this.color.set(o.color); this.head.set(o.head); this.next.set(o.next);
    this.lc.set(o.lc); this.ls.set(o.ls); this.lq.set(o.lq); this.size.set(o.size);
    this.empties.set(o.empties); this.where.set(o.where);
    this.ne = o.ne; this.ko = o.ko; this.side = o.side; this.last = o.last; this.last2 = o.last2;
    return this;
  }

  atari(h) { const c = this.lc[h]; return c > 0 && c * this.lq[h] === this.ls[h] * this.ls[h]; }

  onlyLiberty(h) { return this.ls[h] / this.lc[h]; }

  legal(p, c) {
    if (this.color[p] !== 0 || p === this.ko) return false;
    for (let i = 0; i < 4; i += 1) {
      const q = p + this.d4[i];
      const k = this.color[q];
      if (k === 0) return true;
      if (k === WALL) continue;
      if ((k === c) !== this.atari(this.head[q])) return true;
    }
    return false;
  }

  play(p, c) {
    const { color, head, next, lc, ls, lq, size, d4, where, empties } = this;
    this.last2 = this.last;
    this.last = p;
    this.ko = 0;
    this.side = 3 - c;
    if (!p) return;
    color[p] = c;
    this.ne -= 1;
    const tail = empties[this.ne];
    empties[where[p]] = tail;
    where[tail] = where[p];
    where[p] = -1;
    head[p] = p; next[p] = p; size[p] = 1; lc[p] = 0; ls[p] = 0; lq[p] = 0;
    for (let i = 0; i < 4; i += 1) {
      const q = p + d4[i];
      const k = color[q];
      if (k === 0) { lc[p] += 1; ls[p] += q; lq[p] += q * q; }
      else if (k !== WALL) { const h = head[q]; lc[h] -= 1; ls[h] -= p; lq[h] -= p * p; }
    }
    let taken = 0;
    let spot = 0;
    for (let i = 0; i < 4; i += 1) {
      const q = p + d4[i];
      if (color[q] === c) this.merge(p, q);
      else if (color[q] === 3 - c && lc[head[q]] === 0) { taken += size[head[q]]; spot = q; this.capture(head[q]); }
    }
    const h = head[p];
    if (taken === 1 && size[h] === 1 && lc[h] === 1) this.ko = spot;
  }

  merge(a, b) {
    const { head, next, lc, ls, lq, size } = this;
    let x = head[a];
    let y = head[b];
    if (x === y) return;
    if (size[x] < size[y]) [x, y] = [y, x];
    let s = y;
    do { head[s] = x; s = next[s]; } while (s !== y);
    [next[x], next[y]] = [next[y], next[x]];
    lc[x] += lc[y]; ls[x] += ls[y]; lq[x] += lq[y]; size[x] += size[y];
  }

  capture(h) {
    const { color, head, next, lc, ls, lq, d4 } = this;
    const foe = 3 - color[h];
    let s = h;
    do {
      const after = next[s];
      this.free(s);
      for (let i = 0; i < 4; i += 1) {
        const q = s + d4[i];
        if (color[q] === foe) { const k = head[q]; lc[k] += 1; ls[k] += s; lq[k] += s * s; }
      }
      s = after;
    } while (s !== h);
  }

  isEye(p, c) {
    const { color, d4, dg } = this;
    for (let i = 0; i < 4; i += 1) { const k = color[p + d4[i]]; if (k !== c && k !== WALL) return false; }
    let bad = 0;
    let edge = 0;
    for (let i = 0; i < 4; i += 1) { const k = color[p + dg[i]]; if (k === WALL) edge = 1; else if (k === 3 - c) bad += 1; }
    return bad + edge < 2;
  }

  /** p 에 두면 생기는 돌 무리의 활로를 2개(또는 limit)까지만 센다. 따내는 수는 넉넉한 것으로 본다. */
  libertiesAfter(p, c, limit = 2) {
    const { color, head, next, d4 } = this;
    let a = 0;
    let b = 0;
    let n = 0;
    const heads = [];
    for (let i = 0; i < 4; i += 1) {
      const q = p + d4[i];
      const k = color[q];
      if (k === 0) { n += 1; if (n === 1) a = q; else b = q; }
      else if (k === 3 - c) { if (this.atari(head[q])) return limit; }
      else if (k === c && !heads.includes(head[q])) heads.push(head[q]);
    }
    if (n >= limit) return limit;
    const libs = n === 0 ? [] : n === 1 ? [a] : [a, b];
    for (const h of heads) {
      let s = h;
      do {
        for (let i = 0; i < 4; i += 1) {
          const q = s + d4[i];
          if (color[q] === 0 && q !== p && !libs.includes(q)) { libs.push(q); if (libs.length >= limit) return limit; }
        }
        s = next[s];
      } while (s !== h);
    }
    return libs.length;
  }

  /** 무리의 활로 목록 (limit 개까지) */
  liberties(h, limit) {
    const { color, next, d4 } = this;
    const libs = [];
    let s = h;
    do {
      for (let i = 0; i < 4; i += 1) {
        const q = s + d4[i];
        if (color[q] === 0 && !libs.includes(q)) { libs.push(q); if (libs.length >= limit) return libs; }
      }
      s = next[s];
    } while (s !== h);
    return libs;
  }

  /** 무리와 맞닿은, 단수에 몰린 상대 돌을 따내는 자리 */
  captureNextTo(h) {
    const { color, head, next, d4 } = this;
    const foe = 3 - color[h];
    let s = h;
    do {
      for (let i = 0; i < 4; i += 1) {
        const q = s + d4[i];
        if (color[q] === foe && this.atari(head[q])) return this.onlyLiberty(head[q]);
      }
      s = next[s];
    } while (s !== h);
    return 0;
  }

  /** 흑 집(돌 포함) 빼기 백 집. own 이 있으면 자리별 주인을 더한다. */
  score(own) {
    let diff = 0;
    for (let y = 1; y <= this.n; y += 1) {
      for (let p = y * this.w + 1, end = p + this.n; p < end; p += 1) {
        let c = this.color[p];
        if (c === 0) {
          let mask = 0;
          for (let i = 0; i < 4; i += 1) { const k = this.color[p + this.d4[i]]; if (k !== WALL) mask |= k; }
          c = mask === 3 ? 0 : mask;
        }
        if (c === 1) { diff += 1; if (own) own[p] += 1; } else if (c === 2) { diff -= 1; if (own) own[p] -= 1; }
      }
    }
    return diff;
  }
}

/* 3x3 모양 표: 8칸 * 2비트 */
const PATTERNS = [
  ['XOX', '...', '???'], ['XO.', '...', '?.?'], ['XO?', 'X..', 'x.?'], ['.O.', 'X..', '...'],
  ['XO?', 'O.o', '?o?'], ['XO?', 'O.X', '???'], ['?X?', 'O.O', 'ooo'], ['OX?', 'o.O', '???'],
  ['X.?', 'O.?', '   '], ['OX?', 'X.O', '   '], ['?X?', 'x.O', '   '], ['?XQ', 'x.x', '   '], ['?OX', 'X.O', '   '],
];
export const PAT3 = buildPatterns();

function buildPatterns() {
  const table = new Uint8Array(65536);
  const allow = { X: [1], O: [2], '.': [0], x: [0, 2, 3], o: [0, 1, 3], '?': [0, 1, 2, 3], ' ': [3], Q: [0, 1, 2, 3] };
  const rotate = (g) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => g[2 - c][r]).join(''));
  const flip = (g) => g.map((r) => [...r].reverse().join(''));
  const swap = (g) => g.map((r) => r.replace(/[XOxo]/g, (ch) => ({ X: 'O', O: 'X', x: 'o', o: 'x' })[ch]));
  const add = (g) => {
    const cells = [g[0][0], g[0][1], g[0][2], g[1][0], g[1][2], g[2][0], g[2][1], g[2][2]];
    const walk = (i, code) => {
      if (i === 8) { table[code] = 1; return; }
      for (const v of allow[cells[i]]) walk(i + 1, code | (v << (i * 2)));
    };
    walk(0, 0);
  };
  for (const base of PATTERNS) {
    for (const c of [base, swap(base)]) {
      let g = c;
      for (let r = 0; r < 4; r += 1) { add(g); add(flip(g)); g = rotate(g); }
    }
  }
  return table;
}

export function patternAt(g, p) {
  let code = 0;
  for (let i = 0; i < 8; i += 1) code |= g.color[p + g.d8[i]] << (i * 2);
  return PAT3[code] === 1;
}

