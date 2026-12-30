// 판 크기에 맞춰 선명하게 그리는 캔버스
export class Surface {
  constructor(canvas, box) {
    this.canvas = canvas;
    this.box = box;
    this.ctx = canvas.getContext('2d');
    this.unit = { w: 1, h: 1 };
    this.scale = 1;
  }

  /** 상자 안에 들어가는 가장 큰 크기로 맞춘다. */
  fit(unit) {
    this.unit = unit;
    const { width, height } = this.box.getBoundingClientRect();
    const px = Math.max(40, Math.floor(Math.min(width / unit.w, height / unit.h) * unit.w));
    const ratio = Math.min(3, window.devicePixelRatio || 1);
    const w = px;
    const h = Math.round((px * unit.h) / unit.w);
    this.canvas.width = Math.round(w * ratio);
    this.canvas.height = Math.round(h * ratio);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.scale = this.canvas.width / unit.w;
  }

  paint(draw) {
    const { ctx } = this;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.clearRect(0, 0, this.unit.w, this.unit.h);
    draw(ctx);
  }

  toUnit(event) {
    const r = this.canvas.getBoundingClientRect();
    return { x: ((event.clientX - r.left) / r.width) * this.unit.w, y: ((event.clientY - r.top) / r.height) * this.unit.h };
  }
}
