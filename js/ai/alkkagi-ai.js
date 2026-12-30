// 알까기 봇: 여러 각도와 세기를 실제 물리로 돌려 보고 고른다. 단계마다 손끝 정확도가 다르다.
import { BOARD, MAX_SPEED, RADIUS } from '../games/alkkagi.js';

const LEVELS = [
  { angle: 0.085, power: 0.2, offsets: [0], powers: [0.6, 0.9], checks: 0, reply: 0, time: 300 },
  { angle: 0.034, power: 0.1, offsets: [-0.5, 0, 0.5], powers: [0.5, 0.75, 1], checks: 2, reply: 0, time: 700 },
  { angle: 0.013, power: 0.05, offsets: [-0.8, -0.4, 0, 0.4, 0.8], powers: [0.4, 0.55, 0.7, 0.85, 1], checks: 4, reply: 0, time: 1200 },
  { angle: 0.004, power: 0.015, offsets: [-1.2, -0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9, 1.2], powers: [0.35, 0.45, 0.55, 0.65, 0.75, 0.85, 1], checks: 5, reply: 6, time: 3000 },
];

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

const jitter = (shot, lv) => {
  const angle = shot.angle + gauss() * lv.angle;
  const speed = Math.min(MAX_SPEED, Math.max(25, shot.speed * (1 + gauss() * lv.power)));
  return { i: shot.i, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed };
};
const exact = (s) => ({ i: s.i, vx: Math.cos(s.angle) * s.speed, vy: Math.sin(s.angle) * s.speed });

function evaluate(g, me) {
  let v = 0;
  for (const s of g.stones) {
    if (!s.on) continue;
    const edge = Math.min(s.x, s.y, BOARD - s.x, BOARD - s.y);
    const safe = 10 + Math.min(edge, 22) * 0.07; // 가장자리 돌은 위태롭다.
    v += s.side === me ? safe : -safe;
  }
  const end = g.result();
  if (end) v += end.winner === me ? 60 : end.winner === -1 ? 0 : -60;
  return v;
}

function shotsOf(g, lv) {
  const shots = [];
  g.stones.forEach((s, i) => {
    if (!s.on || s.side !== g.turn) return;
    for (const t of g.stones) {
      if (!t.on || t.side === g.turn) continue;
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      for (const off of lv.offsets) {
        const angle = Math.atan2(dy, dx) + Math.asin(Math.max(-1, Math.min(1, (off * RADIUS) / d)));
        for (const p of lv.powers) shots.push({ i, angle, speed: p * MAX_SPEED });
      }
    }
  });
  return shots;
}

function outcome(g, move, me) {
  const n = g.copy();
  n.play(move);
  return { n, v: evaluate(n, me) };
}

const QUICK = { offsets: [0], powers: [0.6, 1] };

/** 상대의 가장 아픈 응수까지 본 점수 */
function afterReply(n, me) {
  if (n.result()) return evaluate(n, me);
  let worst = Infinity;
  for (const s of shotsOf(n, QUICK)) worst = Math.min(worst, outcome(n, exact(s), me).v);
  return worst;
}

export function chooseAlkkagi(game, levelNo, config, timeScale = 1) {
  const lv = LEVELS[levelNo];
  const me = game.turn;
  const deadline = performance.now() + lv.time * timeScale;
  const shots = shotsOf(game, lv).sort(() => Math.random() - 0.5);
  let scored = [];
  for (const s of shots) {
    scored.push({ s, v: outcome(game, exact(s), me).v });
    if (performance.now() > deadline - lv.time * timeScale * 0.5) break;
  }
  scored.sort((a, b) => b.v - a.v);
  if (lv.checks) {
    // 손이 조금 흔들려도 잘 되는 수를 고른다.
    scored = scored.slice(0, 24).map(({ s, v }) => {
      let sum = v;
      for (let k = 0; k < lv.checks; k += 1) sum += outcome(game, jitter(s, lv), me).v;
      return { s, v: sum / (lv.checks + 1) };
    }).sort((a, b) => b.v - a.v);
  }
  if (lv.reply) {
    const top = scored.slice(0, lv.reply);
    for (const c of top) {
      if (performance.now() > deadline) break;
      c.v = c.v * 0.5 + afterReply(outcome(game, exact(c.s), me).n, me) * 0.5;
      c.seen = true;
    }
    scored = top.filter((c) => c.seen).sort((a, b) => b.v - a.v);
  }
  return jitter(scored[0].s, lv);
}
