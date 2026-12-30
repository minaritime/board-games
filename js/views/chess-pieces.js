// 체스 말 그림 (한 칸을 1로 본 좌표, 가운데가 0,0)
const BASE = 'M-.3 .4 h.6 v-.07 q0 -.05 -.06 -.05 h-.48 q-.06 0 -.06 .05 z';

const SHAPES = {
  1: [BASE, 'M-.19 .28 q.12 -.1 .11 -.29 h-.08 v-.06 h.07 a.155 .155 0 1 1 .18 0 h.07 v.06 h-.08 q-.01 .19 .11 .29 z'],
  2: [BASE, 'M-.21 .28 C-.2 .1 0 .04 .0 -.09 C-.06 -.05 -.12 -.02 -.17 .04 C-.22 .09 -.3 .06 -.3 -.01 C-.3 -.06 -.22 -.14 -.19 -.21 C-.17 -.27 -.13 -.3 -.08 -.32 L-.07 -.42 L.02 -.34 C.2 -.3 .27 -.1 .23 .28 z'],
  3: [BASE, 'M-.2 .28 q.09 -.06 .1 -.16 h-.05 v-.06 h.04 C-.24 -.04 -.17 -.2 0 -.33 C.17 -.2 .24 -.04 .11 .06 h.04 v.06 h-.05 q.01 .1 .1 .16 z', 'M0 -.42 a.05 .05 0 1 1 -.001 0 z'],
  4: [BASE, 'M-.22 .28 l.04 -.36 h-.06 v-.27 h.11 v.08 h.07 v-.08 h.12 v.08 h.07 v-.08 h.11 v.27 h-.06 l.04 .36 z'],
  5: [BASE, 'M-.22 .28 q.05 -.08 .02 -.17 L-.35 -.23 L-.17 -.05 L-.14 -.32 L0 -.09 L.14 -.32 L.17 -.05 L.35 -.23 L.2 .11 q-.03 .09 .02 .17 z', 'M-.36 -.3 a.045 .045 0 1 1 -.001 0 z M-.145 -.41 a.045 .045 0 1 1 -.001 0 z M.145 -.41 a.045 .045 0 1 1 -.001 0 z M.36 -.3 a.045 .045 0 1 1 -.001 0 z'],
  6: [BASE, 'M-.21 .28 q.03 -.07 .01 -.12 C-.42 .02 -.36 -.22 -.17 -.2 C-.08 -.19 -.03 -.14 0 -.08 C.03 -.14 .08 -.19 .17 -.2 C.36 -.22 .42 .02 .2 .16 q-.02 .05 .01 .12 z', 'M-.03 -.15 V-.27 H-.11 V-.34 H-.03 V-.43 H.03 V-.34 H.11 V-.27 H.03 V-.15 z'],
};
const DETAIL = {
  2: 'M-.15 -.18 a.022 .022 0 1 1 -.001 0 z',
  3: 'M-.015 -.2 h.03 v.08 h.08 v.03 h-.08 v.1 h-.03 v-.1 h-.08 v-.03 h.08 z',
};
const paths = {};
const pathOf = (d) => (paths[d] ??= new Path2D(d));

const SKIN = {
  0: { fill: '#fbf6ea', line: '#3a2c20' },
  1: { fill: '#33302f', line: '#0d0c0c' },
};

export function drawChessPiece(ctx, type, side, x, y, scale = 1) {
  const skin = SKIN[side];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.beginPath();
  ctx.ellipse(0.03, 0.4, 0.33, 0.06, 0, 0, 7);
  ctx.fill();
  ctx.lineJoin = 'round';
  ctx.lineWidth = 0.05;
  ctx.strokeStyle = skin.line;
  for (const d of SHAPES[type]) ctx.stroke(pathOf(d));
  const g = ctx.createLinearGradient(-0.3, 0, 0.3, 0);
  g.addColorStop(0, side ? '#5a5552' : '#ffffff');
  g.addColorStop(0.5, skin.fill);
  g.addColorStop(1, side ? '#1f1d1c' : '#d9cfba');
  ctx.fillStyle = g;
  for (const d of SHAPES[type]) ctx.fill(pathOf(d));
  if (DETAIL[type]) { ctx.fillStyle = side ? '#d8d0c2' : skin.line; ctx.fill(pathOf(DETAIL[type])); }
  ctx.restore();
}
