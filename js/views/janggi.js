import { JOL, KING, PASS, PO, SA, cell, from, to, xy } from '../games/janggi.js';
import { dot, INK, ring, wood } from './paint.js';
import { pickAndMove, slide } from './pieces.js';

const HANJA = [['', '車', '包', '馬', '象', '士', '卒', '楚'], ['', '車', '包', '馬', '象', '士', '兵', '漢']];
const COLOR = ['#14694a', '#b3261e'];
const FONT = '"Noto Serif KR", "Nanum Myeongjo", Batang, "AppleMyungjo", "Songti SC", serif';
const isMine = (game, c) => c !== null && !!game.b[c] && game.b[c] !== 255 && game.b[c] >> 3 === game.turn;
const placer = (flipped) => (c) => {
  const p = xy(c);
  return flipped ? { x: 8.5 - p.x, y: 9.5 - p.y } : { x: p.x + 0.5, y: p.y + 0.5 };
};
const sizeOf = (t) => (t === KING ? 0.49 : t === SA || t === JOL ? 0.36 : t === PO ? 0.42 : 0.43);

export const janggiView = {
  size: () => ({ w: 9, h: 10 }),
  duration: 220,
  skip: { label: '한 수 쉼', move: PASS },
  draw(ctx, game, ui) {
    const place = placer(ui.flipped);
    drawBoard(ctx);
    if (game.last?.from) { const p = place(game.last.from); ring(ctx, p.x, p.y, 0.2, 'rgba(216, 67, 43, 0.8)', 0.05); }
    const checked = game.inCheck() ? game.kings[game.turn] : -1;
    for (let c = 12; c < 120; c += 1) {
      const p = game.b[c];
      if (!p || p === 255) continue;
      const at = slide(ui, c, place, game.last);
      const mark = c === ui.selected ? '#2f8f57' : c === checked ? '#d8432b' : c === game.last?.to ? '#e0a020' : null;
      drawPiece(ctx, p & 7, p >> 3, at.x, at.y, mark);
    }
    if (ui.selected === null) return;
    for (const m of game.legalMoves()) {
      if (m === PASS || from(m) !== ui.selected) continue;
      const p = place(to(m));
      if (game.b[to(m)]) ring(ctx, p.x, p.y, 0.47, 'rgba(47, 143, 87, 0.95)', 0.08);
      else dot(ctx, p.x, p.y, 0.13, 'rgba(47, 143, 87, 0.85)');
    }
  },
  hit(x, y, game, ui) {
    if (x < 0 || y < 0 || x >= 9 || y >= 10) return null;
    return ui.flipped ? cell(8 - Math.floor(x), 9 - Math.floor(y)) : cell(Math.floor(x), Math.floor(y));
  },
  click(square, game, ui) {
    const moves = game.legalMoves().filter((m) => m !== PASS);
    return pickAndMove({ square, selected: ui.selected, moves, fromOf: from, toOf: to, isMine: (c) => isMine(game, c) });
  },
};

function drawBoard(ctx) {
  wood(ctx, 9, 10, { base: '#e0b46f', seed: 3 });
  ctx.strokeStyle = INK;
  ctx.lineWidth = 0.035;
  ctx.beginPath();
  for (let y = 0; y < 10; y += 1) { ctx.moveTo(0.5, y + 0.5); ctx.lineTo(8.5, y + 0.5); }
  for (let x = 0; x < 9; x += 1) { ctx.moveTo(x + 0.5, 0.5); ctx.lineTo(x + 0.5, 9.5); }
  for (const top of [0.5, 7.5]) { ctx.moveTo(3.5, top); ctx.lineTo(5.5, top + 2); ctx.moveTo(5.5, top); ctx.lineTo(3.5, top + 2); }
  ctx.stroke();
}

function octagon(ctx, r) {
  ctx.beginPath();
  for (let i = 0; i < 8; i += 1) {
    const a = (Math.PI / 4) * i + Math.PI / 8;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
}

export function drawPiece(ctx, type, side, x, y, mark) {
  const r = sizeOf(type);
  ctx.save();
  ctx.translate(x + 0.03, y + 0.05);
  octagon(ctx, r);
  ctx.fillStyle = 'rgba(50, 25, 5, 0.4)';
  ctx.fill();
  ctx.translate(-0.03, -0.05);
  octagon(ctx, r);
  const g = ctx.createLinearGradient(0, -r, 0, r);
  g.addColorStop(0, '#fff6df');
  g.addColorStop(1, '#ecd3a0');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = mark ?? '#8a5a26';
  ctx.lineWidth = mark ? 0.075 : 0.03;
  ctx.stroke();
  // 작은 글자 크기를 못 그리는 브라우저가 있어 크게 그리고 줄인다.
  ctx.scale(0.01, 0.01);
  ctx.fillStyle = COLOR[side];
  ctx.font = `700 ${Math.round(r * 135)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(HANJA[side][type], 0, r * 8);
  ctx.restore();
}
