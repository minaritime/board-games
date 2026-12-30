// 체스·장기처럼 말을 골라 옮기는 화면의 공통 부분
import { ease, mix } from './paint.js';

/** 움직이는 말의 지금 위치. 움직임이 없으면 제자리 */
export function slide(ui, square, place, last) {
  const here = place(square);
  if (!ui.anim || !last || last.to !== square) return here;
  const start = place(last.from);
  const t = ease(ui.anim.t);
  return { x: mix(start.x, here.x, t), y: mix(start.y, here.y, t) };
}

/** 누른 칸에 따라 고르기·옮기기를 정한다. */
export function pickAndMove({ square, selected, moves, fromOf, toOf, isMine }) {
  if (square === null) return { select: null };
  if (selected !== null) {
    const hits = moves.filter((m) => fromOf(m) === selected && toOf(m) === square);
    if (hits.length === 1) return { move: hits[0] };
    if (hits.length > 1) return { choose: hits };
  }
  return { select: isMine(square) && square !== selected ? square : null };
}
