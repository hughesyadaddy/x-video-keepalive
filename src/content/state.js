// The one place shared mutable state lives. Modules read and write S.<field>; nothing else
// keeps its own copy of these.
export const S = {
  // input
  lastInputAt: -1e9, // never: a video that autoplays right after page load is not "yours"
  lastInputTarget: null,
  lastInputKey: '',
  extAt: 0,
  extLast: 0,
  mx: -1, // pointer position, -1 when it is over no page
  my: -1,
  ptrFrame: null, // the iframe the pointer is inside (it told us), or null
  // windowed fullscreen: { video, box, holder, style, controls, wasPlaying, scrolls, ctl } or null
  win: null,
  // expanded image / GIF: { el, box, scrolls } or null
  overlay: null,
  // the video that just moved in or out of windowed; X's re-mounted copy is silenced for a while
  settle: { video: null, until: 0 },
  // expand button
  btn: null,
  btnVideo: null,
  // settings from bridge.js (same ones the old Windowed Fullscreen extension had)
  cfg: { e: true, p: 0, s: 32, h: 10, v: 10 },
  // keys we took on keydown, so keypress/keyup are swallowed too
  claimed: new Set(),
};
