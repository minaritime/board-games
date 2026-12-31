// 오목 봇: 모양 표를 이용한 알파베타 + 연속 넷(VCF) 수읽기
import { CELLS, P } from '../games/omok.js';

const WIN = 100000;
// guard: 아직 급하지 않은 상대 모양을 미리 막으려는 정도. 낮을수록 눈앞의 셋·넷이 생긴 뒤에야 막는다.
// missFour·missThree: 상대의 넷·셋을 못 보고 지나칠 확률. 판이 복잡해질수록 이 값에 가까워지고 초반에는 드물다.
const BUSY_AT = 24;
const LEVELS = [
  { depth: 0, width: 14, time: 200, noise: 260, vcf: 0, missFour: 0.5, missThree: 0.8, guard: 0 },
  { depth: 0, width: 10, time: 200, noise: 150, vcf: 0, missFour: 0, missThree: 0.55, guard: 0 },
  { depth: 0, width: 10, time: 200, noise: 35, vcf: 0, missFour: 0, missThree: 0.04, guard: 0.5 },
  { depth: 16, width: 16, time: 3000, noise: 0, vcf: 14, missFour: 0, missThree: 0, guard: 1 },
];
const INDEX = new Int16Array(625).fill(-1);
CELLS.forEach((c, i) => { INDEX[c] = i; });

const rnd32 = () => (Math.random() * 4294967296) | 0;
const ZOBRIST = [0, 1].map(() => Int32Array.from({ length: 625 }, rnd32));
const ZOBRIST2 = [0, 1].map(() => Int32Array.from({ length: 625 }, rnd32));
const TT_BITS = 18;
const TT_MASK = (1 << TT_BITS) - 1;

class Timeout extends Error {}

class Searcher {
  constructor(game, level) {
    this.g = game;
    this.level = level;
    this.deadline = performance.now() + level.time;
    this.nodes = 0;
    this.h1 = 0;
    this.h2 = 0;
    this.ttKey = new Int32Array(1 << TT_BITS);
    this.ttInfo = new Int32Array(1 << TT_BITS); // 깊이 | 종류 | 칸
    this.ttScore = new Int32Array(1 << TT_BITS);
    for (const c of CELLS) if (game.board[c]) this.flip(c, game.board[c] - 1);
  }

  flip(c, side) {
    this.h1 ^= ZOBRIST[side][c];
    this.h2 ^= ZOBRIST2[side][c];
  }

  put(c, side) { this.g.touch(c, side, 1); this.flip(c, side); }

  take(c, side) { this.g.touch(c, side, -1); this.flip(c, side); }

  tick() {
    this.nodes += 1;
    if ((this.nodes & 255) === 0 && performance.now() > this.deadline) throw new Timeout();
  }

  /** 판을 훑어 급한 수를 찾는다. */
  scan(side) {
    const g = this.g;
    const opp = side ^ 1;
    const out = { win: 0, block: 0, block2: 0, open4: 0, urgent: false, moves: [] };
    for (const c of CELLS) {
      if (g.board[c] !== 0) continue;
      const mv = g.value[side][c];
      const ov = g.value[opp][c];
      if (mv + ov === 0) continue;
      const mine = g.strength(side, c);
      const theirs = g.strength(opp, c);
      const mp = mine & 15;
      if (mp === P.FIVE) { out.win = c; return out; }
      const tp = theirs & 15;
      if (tp === P.FIVE) { if (out.block) out.block2 = c; else out.block = c; }
      const myDouble = mine >> 8 >= 2;
      const opDouble = theirs >> 8 >= 2;
      if (myDouble && side === 0) continue; // 흑은 쌍삼 금지
      const myFours = (mine >> 4) & 15;
      const opFours = (theirs >> 4) & 15;
      if (mp === P.OPEN4 || myFours >= 2) out.open4 = c;
      const opThreat = (tp === P.OPEN4 || opFours >= 2) && !(opDouble && opp === 0);
      if (opThreat) out.urgent = true;
      const guard = tp === P.OPEN4 ? 1 : this.level.guard;
      let score = mv * 1.15 + ov * guard;
      if (myFours && mine >> 8) score += 300;
      if (opFours && theirs >> 8 === 1) score += guard * 150;
      if (myDouble) score += 200;
      if (opDouble && opp === 1) score += guard * 120;
      out.moves.push({ c, score, four: myFours > 0, stop: tp >= P.FOUR });
    }
    return out;
  }

  candidates(scan, width) {
    const pool = scan.urgent ? scan.moves.filter((m) => m.four || m.stop) : scan.moves;
    return pool.sort((a, b) => b.score - a.score).slice(0, scan.urgent ? 24 : width);
  }

  /** 넷만 이어서 이길 수 있으면 첫 수를, 아니면 0을 돌려준다. */
  vcf(side, depth) {
    this.tick();
    const s = this.scan(side);
    if (s.win) return s.win;
    if (s.block2) return 0;
    if (s.open4 && !s.block) return s.open4;
    if (depth <= 0) return 0;
    const opp = side ^ 1;
    const fours = s.moves.filter((m) => m.four && (!s.block || m.c === s.block)).sort((a, b) => b.score - a.score).slice(0, 8);
    for (const { c } of fours) {
      this.put(c, side);
      const reply = this.scan(side).win; // 상대가 막아야 하는 칸
      let won = false;
      if (reply && (this.g.strength(opp, reply) & 15) !== P.FIVE && !this.hasFive(opp)) {
        if (this.g.forbidden(opp, reply)) won = true;
        else {
          this.put(reply, opp);
          try { won = this.vcf(side, depth - 2) !== 0; } finally { this.take(reply, opp); }
        }
      }
      this.take(c, side);
      if (won) return c;
    }
    return 0;
  }

  hasFive(side) {
    return CELLS.some((c) => this.g.board[c] === 0 && this.g.value[side][c] >= 400 && (this.g.strength(side, c) & 15) === P.FIVE);
  }

  search(side, depth, alpha, beta, ply) {
    this.tick();
    const s = this.scan(side);
    if (s.win) return WIN - ply - 1;
    if (s.block2) return -(WIN - ply - 2);
    if (s.block) {
      if (this.g.forbidden(side, s.block)) return -(WIN - ply - 2);
      if (ply > 40) return this.evaluate(side);
      this.put(s.block, side);
      try { return -this.search(side ^ 1, depth, -beta, -alpha, ply + 1); } finally { this.take(s.block, side); }
    }
    if (s.open4) return WIN - ply - 3;
    if (depth <= 0) {
      if (this.level.vcf && this.vcf(side, 4)) return WIN - ply - 9;
      return this.evaluate(side);
    }
    const slot = (this.h1 ^ side) & TT_MASK;
    let first = 0;
    if (this.ttKey[slot] === this.h2) {
      const info = this.ttInfo[slot];
      first = info >> 8;
      if ((info & 63) >= depth) {
        const v = this.ttScore[slot];
        const kind = (info >> 6) & 3;
        if (kind === 1 || (kind === 2 && v >= beta) || (kind === 3 && v <= alpha)) return v;
      }
    }
    const list = this.candidates(s, this.level.width);
    if (!list.length) return 0;
    const at = list.findIndex((m) => m.c === first);
    if (at > 0) list.unshift(...list.splice(at, 1));
    let best = -Infinity;
    let bestMove = 0;
    let low = alpha;
    for (let i = 0; i < list.length; i += 1) {
      const { c } = list[i];
      this.put(c, side);
      let v;
      try {
        if (i === 0) v = -this.search(side ^ 1, depth - 1, -beta, -low, ply + 1);
        else {
          v = -this.search(side ^ 1, depth - 1, -low - 1, -low, ply + 1);
          if (v > low && v < beta) v = -this.search(side ^ 1, depth - 1, -beta, -low, ply + 1);
        }
      } finally { this.take(c, side); }
      if (v > best) { best = v; bestMove = c; }
      if (v > low) low = v;
      if (low >= beta) break;
    }
    this.ttKey[slot] = this.h2;
    this.ttScore[slot] = best;
    this.ttInfo[slot] = depth | ((best >= beta ? 2 : best > alpha ? 1 : 3) << 6) | (bestMove << 8);
    return best;
  }

  evaluate(side) {
    return Math.round(this.g.sum[side] * 1.2 - this.g.sum[side ^ 1]);
  }
}

function opening(game) {
  if (game.count === 0) return 7 * 15 + 7;
  if (game.count > 1) return -1;
  const x = game.last % 15;
  const y = (game.last - x) / 15;
  const toward = (v) => (v > 7 ? -1 : v < 7 ? 1 : Math.random() < 0.5 ? 1 : -1);
  const nx = x + toward(x);
  const ny = y + (Math.random() < 0.6 ? toward(y) : 0);
  return ny * 15 + nx;
}

export function chooseOmok(game, levelNo, config, timeScale = 1) {
  const early = opening(game);
  if (early >= 0) return early;
  const base = LEVELS[levelNo];
  const level = { ...base, time: base.time * timeScale };
  const se = new Searcher(game, level);
  const side = game.turn;
  const s = se.scan(side);
  if (s.win) return INDEX[s.win];
  const busy = Math.min(1, game.count / BUSY_AT);
  const seesFour = Math.random() >= level.missFour * busy;
  if (s.block && seesFour && !game.forbidden(side, s.block)) return INDEX[s.block];
  const isBlind = Math.random() < level.missThree * busy;
  if (s.open4 && !isBlind) return INDEX[s.open4];
  if (isBlind) s.urgent = false;
  let list = se.candidates(s, level.width + 6);
  if (!list.length) return CELLS.findIndex((c, m) => game.legal(m));
  if (level.vcf) {
    try { const c = se.vcf(side, level.vcf); if (c) return INDEX[c]; } catch (e) { if (!(e instanceof Timeout)) throw e; }
    se.deadline = performance.now() + level.time;
  }
  if (level.depth === 0) return INDEX[pickNoisy(list.map((m) => ({ c: m.c, v: m.score })), level.noise)];
  let best = list[0].c;
  try {
    for (let depth = 2; depth <= level.depth; depth += 2) {
      let alpha = -Infinity;
      const scored = [];
      for (const { c } of list) {
        se.put(c, side);
        let v;
        try {
          const floor = level.noise ? -Infinity : alpha;
          v = -se.search(side ^ 1, depth - 1, -Infinity, -floor, 1);
        } finally { se.take(c, side); }
        scored.push({ c, score: v, v });
        if (v > alpha) { alpha = v; if (!level.noise) best = c; }
      }
      list = scored.sort((a, b) => b.v - a.v);
      best = level.noise ? pickNoisy(list, level.noise) : list[0].c;
      if (Math.abs(list[0].v) > WIN - 100) break;
    }
  } catch (e) { if (!(e instanceof Timeout)) throw e; }
  return INDEX[best];
}

function pickNoisy(list, noise) {
  return list.map((m) => ({ c: m.c, v: m.v + (Math.random() - 0.5) * 2 * noise })).reduce((a, b) => (b.v > a.v ? b : a)).c;
}
