// 바둑 봇: 몬테카를로 트리 탐색(RAVE) + 모양·축·단수 지식
import { KOMI, PASS } from '../games/baduk.js';
import { GoBoard, patternAt } from './go-board.js';

const LEVELS = [
  { playouts: 20, time: 2000, ladder: false, loose: 0.7, spread: 25 },
  { playouts: 60, time: 2000, ladder: false, loose: 0.3, spread: 10 },
  { playouts: 500, time: 4000, ladder: false, loose: 0 },
  { playouts: 1e9, time: 4500, ladder: true, loose: 0 },
];
const EXPAND_AT = 6;
export const TUNE = { rave: 3000, explore: 0, priorScale: 1, nearMiss: 0.92, shape: 0.95, selfAtari: 0.6, opening: true, strict: true };
const PRIOR = { even: 10, selfAtari: 14, captureOne: 15, captureMany: 30, save: 30, pattern: 10, near: [24, 22, 8], open: 10, edge: 12, ladder: 40 };
const RESIGN = 0.05;

const rand = (n) => (Math.random() * n) | 0;

/* ---------- 무작위 대국 ---------- */
class Playout {
  constructor(size, tune = TUNE) {
    this.t = tune;
    this.g = new GoBoard(size);
    this.first = new Uint8Array(this.g.area); // 자리마다 처음 둔 색 (RAVE)
    this.pool = new Int16Array(16);
  }

  run(depthBase) {
    const g = this.g;
    const limit = g.n * g.n * 2 + 30;
    let passes = 0;
    for (let i = depthBase; i < limit && passes < 2; i += 1) {
      const c = g.side;
      const p = this.pick(c);
      if (p) { passes = 0; if (!this.first[p]) this.first[p] = c; } else passes += 1;
      g.play(p, c);
    }
  }

  pick(c) {
    const g = this.g;
    if (g.last && Math.random() < this.t.nearMiss) {
      const p = this.urgent(c);
      if (p) return p;
    }
    if (g.last && Math.random() < this.t.shape) {
      const p = this.shape(c);
      if (p) return p;
    }
    return this.random(c);
  }

  /** 방금 둔 돌 때문에 생긴 단수 살리기·따내기 */
  urgent(c) {
    const g = this.g;
    const h = g.head[g.last];
    if (g.color[g.last] === 3 - c && g.atari(h)) {
      const p = g.onlyLiberty(h);
      if (g.legal(p, c)) return p;
    }
    for (let i = 0; i < 4; i += 1) {
      const q = g.last + g.d4[i];
      if (g.color[q] !== c || !g.atari(g.head[q])) continue;
      const take = g.captureNextTo(g.head[q]);
      if (take && g.legal(take, c)) return take;
      const run = g.onlyLiberty(g.head[q]);
      if (g.legal(run, c) && g.libertiesAfter(run, c) >= 2) return run;
    }
    return 0;
  }

  shape(c) {
    const g = this.g;
    let n = 0;
    for (let i = 0; i < 8; i += 1) {
      const p = g.last + g.d8[i];
      if (g.color[p] === 0 && patternAt(g, p) && g.legal(p, c) && !g.isEye(p, c)) { this.pool[n] = p; n += 1; }
    }
    while (n) {
      const k = rand(n);
      const p = this.pool[k];
      if (g.libertiesAfter(p, c) >= 2) return p;
      n -= 1;
      this.pool[k] = this.pool[n];
    }
    return 0;
  }

  random(c) {
    const g = this.g;
    const n = g.ne;
    if (!n) return 0;
    const start = rand(n);
    let spare = 0;
    for (let i = 0; i < n; i += 1) {
      const p = g.empties[(start + i) % n];
      if (g.isEye(p, c) || !g.legal(p, c)) continue;
      if (g.libertiesAfter(p, c) < 2 && Math.random() < this.t.selfAtari) { if (!spare) spare = p; continue; }
      return p;
    }
    return spare;
  }
}

/* ---------- 축 읽기 ---------- */
const LADDER_LIMIT = 160;

/** 단수에 몰린 무리(at 위치)가 달아나 살 수 있으면 true */
function canEscape(g, at, budget, depth) {
  const c = g.color[at];
  if (budget.n <= 0 || depth > 60) return true;
  budget.n -= 1;
  const tries = [g.captureNextTo(g.head[at]), g.onlyLiberty(g.head[at])];
  for (const p of tries) {
    if (!p || !g.legal(p, c)) continue;
    const n = new GoBoard(g.n).copyFrom(g);
    n.play(p, c);
    const libs = n.liberties(n.head[at], 3);
    if (libs.length >= 3) return true;
    if (libs.length < 2) continue;
    if (!libs.some((q) => chases(n, at, q, budget, depth))) return true;
  }
  return false;
}

/** 활로가 둘인 무리를 q 로 몰아 잡을 수 있으면 true */
function chases(g, at, q, budget, depth) {
  const foe = 3 - g.color[at];
  if (!g.legal(q, foe) || g.libertiesAfter(q, foe) < 2) return false;
  const n = new GoBoard(g.n).copyFrom(g);
  n.play(q, foe);
  return n.color[at] !== 0 && n.atari(n.head[at]) && !canEscape(n, at, budget, depth + 1);
}

/* ---------- 트리 ---------- */
class Node {
  constructor(moves, prior) {
    const n = moves.length;
    this.moves = moves;
    this.pv = prior.pv;
    this.pw = prior.pw;
    this.v = new Int32Array(n);
    this.w = new Float32Array(n);
    this.av = new Int32Array(n);
    this.aw = new Float32Array(n);
    this.kids = new Array(n).fill(null);
  }

  select(T) {
    let total = 1;
    if (T.explore) for (let i = 0; i < this.v.length; i += 1) total += this.v[i];
    const lg = T.explore ? T.explore * Math.sqrt(Math.log(total + 1)) : 0;
    let best = 0;
    let top = -1;
    for (let i = 0; i < this.moves.length; i += 1) {
      const v = this.v[i] + this.pv[i];
      let q = (this.w[i] + this.pw[i]) / v;
      const a = this.av[i];
      if (a) {
        const beta = a / (a + v + (v * a) / T.rave);
        q = beta * (this.aw[i] / a) + (1 - beta) * q;
      }
      q += lg ? lg / Math.sqrt(v) : 0.0008 / (1 + this.v[i]);
      if (q > top) { top = q; best = i; }
    }
    return best;
  }
}

/** 가장 가까운 돌까지의 거리. 네 칸 넘게 떨어졌으면 9 */
function nearestStone(g, x, y) {
  let best = 9;
  for (let dy = -4; dy <= 4; dy += 1) {
    for (let dx = -4; dx <= 4; dx += 1) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d > 4 || d >= best || x + dx < 1 || y + dy < 1 || x + dx > g.n || y + dy > g.n) continue;
      const c = g.color[(y + dy) * g.w + x + dx];
      if (c === 1 || c === 2) best = d;
    }
  }
  return best;
}

class Tree {
  constructor(root, level, tune) {
    this.t = tune;
    this.rootBoard = root;
    this.level = level;
    this.out = new Playout(root.n, tune);
    this.dist = new Int16Array(root.area);
    this.path = [];
    this.root = null;
  }

  expand(g, isRoot) {
    const c = g.side;
    const moves = [];
    const pv = [];
    const pw = [];
    const urgent = this.level.ladder ? this.ladders(g, c, isRoot) : new Map();
    const near = this.nearLast(g);
    for (let k = 0; k < g.ne; k += 1) {
      const p = g.empties[k];
      if (!g.legal(p, c) || g.isEye(p, c) || this.isPointless(g, p)) continue;
      let v = PRIOR.even;
      let w = PRIOR.even / 2;
      const good = (n) => { v += n; w += n; };
      const bad = (n) => { v += n; };
      const libs = g.libertiesAfter(p, c);
      if (libs < 2) bad(PRIOR.selfAtari);
      for (let i = 0; i < 4; i += 1) {
        const q = p + g.d4[i];
        const col = g.color[q];
        if (col === 0 || col === 3 || !g.atari(g.head[q])) continue;
        const size = g.size[g.head[q]];
        if (col === 3 - c) good(size > 1 ? PRIOR.captureMany : PRIOR.captureOne);
        else if (libs >= 2 && !urgent.has(p)) good(size > 1 ? PRIOR.save : PRIOR.captureOne);
      }
      const extra = urgent.get(p);
      if (extra) { if (extra > 0) good(extra); else bad(-extra); }
      if (patternAt(g, p)) good(PRIOR.pattern);
      const d = near(p);
      if (d < 3) good(PRIOR.near[d]);
      this.openArea(g, p, good, bad);
      moves.push(p); pv.push(v * this.t.priorScale); pw.push(w * this.t.priorScale);
    }
    if (!moves.length) { moves.push(0); pv.push(PRIOR.even); pw.push(PRIOR.even / 2); }
    return new Node(Int16Array.from(moves), { pv: Float32Array.from(pv), pw: Float32Array.from(pw) });
  }

  /** 마지막 수에서 가까운 정도: 0 맞닿음, 1 한 칸 건너, 2 그다음 */
  nearLast(g) {
    if (!g.last) return () => 9;
    const lx = g.last % g.w;
    const ly = Math.floor(g.last / g.w);
    return (p) => {
      const dx = Math.abs((p % g.w) - lx);
      const dy = Math.abs(Math.floor(p / g.w) - ly);
      const d = dx + dy + Math.max(dx, dy);
      return d <= 2 ? 0 : d <= 3 ? 0 : d <= 4 ? 1 : d <= 6 ? 2 : 9;
    };
  }

  /** 넓은 판에서 근처에 돌이 없는 1·2선 */
  isPointless(g, p) {
    if (g.n < 13 || !this.t.strict) return false;
    const x = p % g.w;
    const y = Math.floor(p / g.w);
    return Math.min(x, y, g.n + 1 - x, g.n + 1 - y) <= 2 && nearestStone(g, x, y) > 2;
  }

  /** 돌에서 먼 자리는 줄 높이로 판단한다: 3·4선은 좋게, 1·2선은 나쁘게, 넓은 판의 가운데는 조금 나쁘게. */
  openArea(g, p, good, bad) {
    const x = p % g.w;
    const y = Math.floor(p / g.w);
    const line = Math.min(x, y, g.n + 1 - x, g.n + 1 - y);
    const isWide = g.n >= 13 && this.t.opening;
    const d = nearestStone(g, x, y);
    if (line <= 2) {
      if (d > (isWide ? 2 : 3)) bad(isWide ? PRIOR.edge * 3 : PRIOR.edge);
      else if (isWide && line === 1 && d > 1) bad(PRIOR.edge);
      return;
    }
    if (line <= 4) { if (d > 3) good(isWide ? PRIOR.open * 2 : PRIOR.open); else if (isWide && d === 3) good(PRIOR.open / 2); return; }
    if (isWide && d > 3) bad(PRIOR.edge);
  }

  /** 축으로 잡히거나 살릴 수 있는 돌을 찾아 자리마다 가산점을 매긴다. */
  ladders(g, c, isRoot) {
    const out = new Map();
    const seen = new Set();
    const spots = [];
    if (isRoot) { for (let p = g.w; p < g.area - g.w; p += 1) if (g.color[p] === 1 || g.color[p] === 2) spots.push(p); }
    else for (const base of [g.last, g.last2]) if (base) for (const d of [0, ...g.d4]) { const k = g.color[base + d]; if (k === 1 || k === 2) spots.push(base + d); }
    for (const p of spots) {
      const h = g.head[p];
      if (seen.has(h)) continue;
      seen.add(h);
      const libs = g.liberties(h, 3);
      if (libs.length > 2) continue;
      const worth = PRIOR.ladder + Math.min(40, g.size[h] * 5);
      const budget = { n: isRoot ? LADDER_LIMIT : 40 };
      if (libs.length === 1 && g.color[h] === c) {
        out.set(libs[0], canEscape(g, h, budget, 0) ? worth : -worth);
        const take = g.captureNextTo(h);
        if (take) out.set(take, worth);
      } else if (libs.length === 2 && g.color[h] !== c) {
        for (const q of libs) if (chases(g, h, q, budget, 0)) out.set(q, (out.get(q) ?? 0) + worth);
      }
    }
    return out;
  }

  simulate() {
    const g = this.out.g.copyFrom(this.rootBoard);
    const first = this.out.first.fill(0);
    const path = this.path;
    path.length = 0;
    let node = this.root;
    let depth = 0;
    while (node) {
      const i = node.select(this.t);
      const p = node.moves[i];
      const c = g.side;
      path.push(node, i, c);
      if (p && !first[p]) first[p] = c;
      g.play(p, c);
      depth += 1;
      if (!p && !g.last2) break;
      const kid = node.kids[i];
      if (!kid && node.v[i] + 1 >= EXPAND_AT) node.kids[i] = this.expand(g, false);
      node = kid;
    }
    this.out.run(depth);
    const diff = g.score(null) - KOMI;
    const black = (diff > 0 ? 0.92 : 0) + 0.08 * (0.5 + Math.max(-0.5, Math.min(0.5, diff / (g.n * g.n))));
    for (let k = 0; k < path.length; k += 3) {
      const nd = path[k];
      const c = path[k + 2];
      const r = c === 1 ? black : 1 - black;
      nd.v[path[k + 1]] += 1;
      nd.w[path[k + 1]] += r;
      for (let i = 0; i < nd.moves.length; i += 1) if (first[nd.moves[i]] === c) { nd.av[i] += 1; nd.aw[i] += r; }
    }
  }
}

/* ---------- 형세 ---------- */
function ownership(root, count) {
  const out = new Playout(root.n);
  const own = new Float32Array(root.area);
  for (let i = 0; i < count; i += 1) {
    out.g.copyFrom(root);
    if (i & 1) out.g.side = 3 - out.g.side;
    out.g.last = 0;
    out.first.fill(0);
    out.run(0);
    out.g.score(own);
  }
  return own.map((v) => v / count);
}

/** 죽은 돌 찾기: 무리 전체의 평균 주인이 상대 쪽이면 죽은 것으로 본다. */
function deadStones(root, own) {
  const sum = new Map();
  for (let p = 0; p < root.area; p += 1) {
    if (root.color[p] !== 1 && root.color[p] !== 2) continue;
    const h = root.head[p];
    sum.set(h, (sum.get(h) ?? 0) + own[p] * (root.color[p] === 1 ? 1 : -1));
  }
  const dead = [];
  for (let p = 0; p < root.area; p += 1) {
    const c = root.color[p];
    if ((c === 1 || c === 2) && sum.get(root.head[p]) / root.size[root.head[p]] < -0.2) dead.push(root.toIndex(p));
  }
  return dead;
}

export function judgeBaduk(game) {
  const root = GoBoard.from(game);
  return { dead: deadStones(root, ownership(root, 800)) };
}

/** 끝낼 때가 되었는지: 이기고 있는데 상대가 쉬었거나, 모든 자리의 주인이 정해졌을 때 */
function shouldPass(game, root) {
  if (game.count < game.size * 2) return false;
  const own = ownership(root, 300);
  let isSettled = true;
  for (let p = 0; p < root.area; p += 1) if (root.color[p] !== 3 && Math.abs(own[p]) < 0.72) { isSettled = false; break; }
  if (isSettled) return true;
  if (game.last !== PASS) return false;
  const trial = Object.assign(Object.create(Object.getPrototypeOf(game)), game);
  trial.finish(deadStones(root, own));
  return trial.final.winner === game.turn;
}

/* ---------- 포석 ---------- */
function openingMove(game) {
  const n = game.size;
  if (n < 13) return game.count === 0 ? (n * n - 1) / 2 : null;
  if (game.count > 12) return null;
  const near = 3;
  const far = n - 4;
  const half = Math.floor(n / 2) - 1;
  const spots = [];
  for (const [cx, cy, x0, y0] of [[near, near, 0, 0], [far, near, n - half, 0], [near, far, 0, n - half], [far, far, n - half, n - half]]) {
    let isEmpty = true;
    for (let y = y0; y < y0 + half; y += 1) for (let x = x0; x < x0 + half; x += 1) if (game.board[y * n + x]) isEmpty = false;
    if (!isEmpty) continue;
    const inX = cx === near ? 2 : n - 3;
    const inY = cy === near ? 2 : n - 3;
    spots.push([cx, cy], [cx, cy], [inX, cy], [cx, inY]);
  }
  if (!spots.length) return null;
  const [x, y] = spots[rand(spots.length)];
  return y * n + x;
}

/** 한 일꾼이 맡은 탐색. 정해진 수(forced)나 첫 수별 통계(stats)를 돌려준다. */
export function searchBaduk(game, levelNo, timeScale = 1, tune = TUNE) {
  const opening = openingMove(game);
  if (opening !== null && game.legal(opening)) return { forced: opening };
  const root = GoBoard.from(game);
  if (shouldPass(game, root)) return { forced: PASS };
  const level = LEVELS[levelNo];
  const tree = new Tree(root, level, tune);
  tree.root = tree.expand(root, true);
  const sizeScale = levelNo >= 2 ? (game.size / 9) ** 0.8 : 1;
  const deadline = performance.now() + level.time * timeScale * sizeScale;
  let n = 0;
  while (n < level.playouts && ((n & 15) !== 0 || performance.now() < deadline)) { tree.simulate(); n += 1; }
  const r = tree.root;
  const stats = Array.from(r.moves, (p, i) => ({ m: p ? root.toIndex(p) : PASS, v: r.v[i], w: r.w[i] }));
  return { stats, playouts: n };
}

/** 여러 일꾼의 통계를 합쳐 한 수를 고른다. */
export function mergeBaduk(game, levelNo, parts) {
  const forced = parts.find((p) => p.forced !== undefined);
  if (forced) return forced.forced;
  const sum = new Map();
  for (const { stats } of parts) for (const s of stats) {
    const old = sum.get(s.m) ?? { v: 0, w: 0 };
    sum.set(s.m, { v: old.v + s.v, w: old.w + s.w });
  }
  const list = [...sum].map(([m, s]) => ({ m, ...s })).filter((s) => game.legal(s.m)).sort((a, b) => b.v - a.v);
  if (!list.length) return PASS;
  const top = list[0];
  if (levelNo >= 2 && game.count > game.size * game.size * 0.35 && top.v > 200 && top.w / top.v < RESIGN) return 'resign';
  if (LEVELS[levelNo].loose && Math.random() < LEVELS[levelNo].loose) return list[Math.min(list.length - 1, 1 + rand(LEVELS[levelNo].spread))].m;
  return top.m;
}

export const chooseBaduk = (game, levelNo, config, timeScale = 1) => mergeBaduk(game, levelNo, [searchBaduk(game, levelNo, timeScale)]);
