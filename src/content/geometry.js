// Where a video is and whether it is visible: pure geometry helpers over the page.
import { PLAYER } from './config.js';
import { S } from './state.js';
import { upOne, hostsOf } from './shadow.js';

// How much of the video can actually be seen: clipped by the viewport and by every
// ancestor that clips overflow. X's media viewer slides its videos sideways inside a
// clipped box (no scroll event, no vertical movement), so one axis is not enough.
export const visibleFraction = (v) => {
  const r = v.getBoundingClientRect();
  const area = r.width * r.height;
  if (!area) return 0;
  let l = Math.max(r.left, 0), t = Math.max(r.top, 0), rt = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
  for (let e = upOne(v); e && e !== document.body; e = upOne(e)) {
    const cs = getComputedStyle(e);
    if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
    const q = e.getBoundingClientRect();
    l = Math.max(l, q.left); t = Math.max(t, q.top); rt = Math.min(rt, q.right); b = Math.min(b, q.bottom);
  }
  return (Math.max(0, rt - l) * Math.max(0, b - t)) / area;
};
// Your pause click must land on this video's player; a click on Like or the
// scrollbar right after play is not a pause request.
export const inputWasOnPlayer = (v) => {
  const player = v.closest(PLAYER);
  return !player || (S.lastInputTarget && player.contains(S.lastInputTarget));
};
export const playerOf = (v) => v.closest(PLAYER) || v;
export const boxOf = (v) => playerOf(v).getBoundingClientRect();
// is el (from a hit test or a click, so retargeted to the page) part of v's player?
export const within = (v, el) => v === el || playerOf(v).contains(el) || hostsOf(v).includes(el);
