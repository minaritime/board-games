// 체스·장기·오델로가 함께 쓰는 알파베타 탐색.
// 판(pos)은 side, h1, h2, gen(list, onlyCaptures), make(m), unmake(), inCheck(), evaluate(), order(m), drawn() 을 갖춘다.
export const MATE = 100000;
const MAX_PLY = 64;
const TT_BITS = 19;
const TT_MASK = (1 << TT_BITS) - 1;
const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

class Timeout extends Error {}

const makeTable = () => ({
  key: new Int32Array(1 << TT_BITS),
  move: new Int32Array(1 << TT_BITS),
  score: new Int32Array(1 << TT_BITS),
  info: new Int16Array(1 << TT_BITS),
});

export class Searcher {
  constructor(pos, { time, options }) {
    this.pos = pos;
    this.opt = options;
    this.deadline = performance.now() + time;
    this.nodes = 0;
    this.tt = makeTable();
    this.history = new Int32Array(1 << 16);
    this.killers = new Int32Array(MAX_PLY * 2 + 4);
    this.lists = Array.from({ length: MAX_PLY + 2 }, () => []);
    this.scores = Array.from({ length: MAX_PLY + 2 }, () => []);
  }

  tick() {
    this.nodes += 1;
    if ((this.nodes & 1023) === 0 && performance.now() > this.deadline) throw new Timeout();
  }

  prepare(ply, onlyCaptures, ttMove) {
    const list = this.lists[ply];
    const scores = this.scores[ply];
    list.length = 0;
    this.pos.gen(list, onlyCaptures);
    scores.length = list.length;
    const k1 = this.killers[ply * 2];
    const k2 = this.killers[ply * 2 + 1];
    for (let i = 0; i < list.length; i += 1) {
      const m = list[i];
      if (m === ttMove) { scores[i] = 1e9; continue; }
      const o = this.pos.order(m);
      if (o > 0) scores[i] = 1e7 + o;
      else if (m === k1) scores[i] = 9e6;
      else if (m === k2) scores[i] = 8e6;
      else scores[i] = this.history[m & 0xffff] + o;
    }
    return list;
  }

  /** i번째 자리에 남은 것 중 가장 좋은 수를 가져온다. */
  pick(ply, i) {
    const list = this.lists[ply];
    const scores = this.scores[ply];
    let b = i;
    for (let j = i + 1; j < list.length; j += 1) if (scores[j] > scores[b]) b = j;
    if (b !== i) {
      [list[i], list[b]] = [list[b], list[i]];
      [scores[i], scores[b]] = [scores[b], scores[i]];
    }
    return list[i];
  }

  quiesce(alpha, beta, ply) {
    this.tick();
    const pos = this.pos;
    const stand = pos.evaluate();
    if (stand >= beta || ply >= MAX_PLY || !this.opt.quiesce) return stand;
    let low = stand > alpha ? stand : alpha;
    let best = stand;
    const list = this.prepare(ply, true, 0);
    for (let i = 0; i < list.length; i += 1) {
      const m = this.pick(ply, i);
      if (stand + pos.gain(m) + 200 < low) continue;
      if (!pos.make(m)) continue;
      let v;
      try { v = -this.quiesce(-beta, -low, ply + 1); } finally { pos.unmake(); }
      if (v > best) best = v;
      if (v > low) low = v;
      if (low >= beta) break;
    }
    return best;
  }

  search(depth, alpha, beta, ply, canNull) {
    const pos = this.pos;
    if (ply > 0) {
      const end = pos.drawn();
      if (end) return 0;
    }
    const check = pos.inCheck();
    if (check && ply < MAX_PLY - 10) depth += 1;
    if (depth <= 0 || ply >= MAX_PLY) return this.quiesce(alpha, beta, ply);
    this.tick();
    const tt = this.tt;
    const slot = pos.h1 & TT_MASK;
    const key = pos.h2 ^ pos.side;
    let ttMove = 0;
    if (tt.key[slot] === key) {
      ttMove = tt.move[slot];
      const info = tt.info[slot];
      if (ply > 0 && (info >> 2) >= depth) {
        const v = fromTable(tt.score[slot], ply);
        const kind = info & 3;
        if (kind === EXACT || (kind === LOWER && v >= beta) || (kind === UPPER && v <= alpha)) return v;
      }
    }
    if (canNull && this.opt.nullMove && !check && depth >= 3 && pos.canNull() && pos.evaluate() >= beta) {
      pos.makeNull();
      let v;
      try { v = -this.search(depth - 3, -beta, -beta + 1, ply + 1, false); } finally { pos.unmakeNull(); }
      if (v >= beta) return Math.abs(v) > MATE - 200 ? beta : v;
    }
    const list = this.prepare(ply, false, ttMove);
    let best = -Infinity;
    let bestMove = 0;
    let low = alpha;
    let tried = 0;
    for (let i = 0; i < list.length; i += 1) {
      const m = this.pick(ply, i);
      const isQuiet = pos.order(m) <= 0;
      if (!pos.make(m)) continue;
      tried += 1;
      let v;
      try {
        if (tried === 1) v = -this.search(depth - 1, -beta, -low, ply + 1, true);
        else {
          const cut = this.opt.reduce && isQuiet && !check && depth >= 3 && tried > 4 ? (tried > 14 ? 2 : 1) : 0;
          v = -this.search(depth - 1 - cut, -low - 1, -low, ply + 1, true);
          if (v > low && cut) v = -this.search(depth - 1, -low - 1, -low, ply + 1, true);
          if (v > low && v < beta) v = -this.search(depth - 1, -beta, -low, ply + 1, true);
        }
      } finally { pos.unmake(); }
      if (v > best) { best = v; bestMove = m; }
      if (v > low) low = v;
      if (low >= beta) {
        if (isQuiet) this.reward(m, depth, ply);
        break;
      }
    }
    if (!tried) return pos.stuck(check, ply);
    tt.key[slot] = key;
    tt.move[slot] = bestMove;
    tt.score[slot] = toTable(best, ply);
    tt.info[slot] = (depth << 2) | (best >= beta ? LOWER : best > alpha ? EXACT : UPPER);
    return best;
  }

  reward(m, depth, ply) {
    if (this.killers[ply * 2] !== m) {
      this.killers[ply * 2 + 1] = this.killers[ply * 2];
      this.killers[ply * 2] = m;
    }
    const h = (this.history[m & 0xffff] += depth * depth);
    if (h > 4e6) for (let i = 0; i < this.history.length; i += 1) this.history[i] >>= 1;
  }

  /** 정해진 깊이까지 모든 첫 수를 정확히 채점한다. */
  scoreAll(depth) {
    const pos = this.pos;
    const moves = [];
    pos.gen(moves, false);
    const out = [];
    for (const m of moves) {
      if (!pos.make(m)) continue;
      let v;
      try { v = -this.search(depth - 1, -Infinity, Infinity, 1, false); } finally { pos.unmake(); }
      out.push({ m, v });
    }
    return out;
  }

  /** 시간이 다할 때까지 깊이를 늘려 가며 가장 좋은 수를 찾는다. */
  best(maxDepth) {
    const slot = this.pos.h1 & TT_MASK;
    let move = 0;
    let score = 0;
    let depth = 1;
    try {
      for (; depth <= maxDepth; depth += 1) {
        score = this.search(depth, -Infinity, Infinity, 0, false);
        move = this.tt.move[slot];
        if (Math.abs(score) > MATE - 200) break;
      }
    } catch (e) { if (!(e instanceof Timeout)) throw e; }
    return { move, score, depth: depth - 1 };
  }
}

const toTable = (v, ply) => (v > MATE - 200 ? v + ply : v < -MATE + 200 ? v - ply : v);
const fromTable = (v, ply) => (v > MATE - 200 ? v - ply : v < -MATE + 200 ? v + ply : v);

/** 채점한 수들 가운데 흔들림을 섞어 하나를 고른다. */
export function pickNoisy(scored, noise) {
  let best = scored[0];
  let top = -Infinity;
  for (const s of scored) {
    const v = s.v + (Math.random() - 0.5) * 2 * noise;
    if (v > top) { top = v; best = s; }
  }
  return best.m;
}

/** 단계 설정에 따라 수를 고른다. scoreDepth 가 있으면 얕게 보고 흔들리게, 없으면 끝까지 읽는다. */
export function decide(pos, level, options) {
  const se = new Searcher(pos, { time: level.scoreDepth ? 20000 : level.time, options });
  if (!level.scoreDepth) return se.best(level.depth).move;
  const scored = se.scoreAll(level.scoreDepth);
  // 사람처럼 가끔은 깊이 생각하지 않고 아무 데나 둔다.
  if (Math.random() < (level.slip ?? 0)) {
    const loose = scored.filter((s) => s.m !== options.pass);
    if (loose.length) return loose[Math.floor(Math.random() * loose.length)].m;
  }
  return pickNoisy(scored, level.noise);
}
