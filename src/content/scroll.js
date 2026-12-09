// Page scroll lock while windowed, and save/restore of every scroll position around it.
import { S } from './state.js';
import { upOne } from './shadow.js';

// While windowed the page behind must not scroll or show a scrollbar, or the box stops short
// of the right edge (the old Windowed Fullscreen extension did the same).
export const lockScroll = () => {
  if (document.getElementById('xvk-style')) return;
  const st = document.createElement('style');
  st.id = 'xvk-style';
  // Never `overflow:hidden`: on html/body it resets the scroll position to 0 (X scrolls the page
  // from <body>, and X then lost your place on leaving). Hiding the scrollbar and swallowing
  // wheel/touch scrolling keeps the page exactly where it was.
  st.textContent = 'html[data-xvk-windowed],html[data-xvk-windowed] body{scrollbar-width:none!important;overscroll-behavior:none!important}html[data-xvk-windowed]::-webkit-scrollbar,html[data-xvk-windowed] body::-webkit-scrollbar{display:none!important}';
  (document.head || document.documentElement).appendChild(st);
};
// The page behind a windowed video must not move: swallow wheel and touch scrolling outside
// the video's own controls while windowed.
const noScroll = (e) => { if (S.win && e.cancelable) e.preventDefault(); };
export const installScrollLock = () => {
  ['wheel', 'touchmove'].forEach((t) => addEventListener(t, noScroll, { capture: true, passive: false }));
};
// Locking page scroll and moving the video out of the page can reset the scroll position
// (X scrolls <body>, not the document). Remember the window, the root, body and every
// scrolled ancestor of the video on entering, and put them back exactly on leaving.
export const saveScroll = (v) => {
  const list = [[window, scrollX, scrollY]];
  const de = document.documentElement;
  for (const el of [de, document.body]) if (el) list.push([el, el.scrollLeft, el.scrollTop]);
  for (let n = upOne(v); n; n = upOne(n)) if (n.scrollTop || n.scrollLeft) list.push([n, n.scrollLeft, n.scrollTop]);
  return list;
};
// The site re-renders around the video for a while after it comes back (X remounts its player, Reddit re-lays the card out), and
// a late layout change drags the page up. Keep putting the position back for a short while, until you scroll or press a key yourself.
let holdTimer = 0;
const dropHold = () => { clearInterval(holdTimer); holdTimer = 0; ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach((t) => removeEventListener(t, dropHold, true)); };
export const restoreScroll = (list) => {
  const put = () => {
    for (const [el, x, y] of list) {
      if (el === window) { if (scrollX !== x || scrollY !== y) scrollTo({ left: x, top: y, behavior: 'instant' }); }
      else if (el.isConnected && (el.scrollLeft !== x || el.scrollTop !== y)) { el.scrollLeft = x; el.scrollTop = y; }
    }
  };
  put();
  requestAnimationFrame(() => { put(); setTimeout(put, 120); });
  dropHold();
  const until = performance.now() + 2000;
  holdTimer = setInterval(() => { if (performance.now() > until) dropHold(); else put(); }, 60);
  // Listeners go on after the key that left windowed has finished (its keyup), so that key does not cancel the hold.
  setTimeout(() => { if (holdTimer) ['wheel', 'touchstart', 'mousedown', 'keydown'].forEach((t) => addEventListener(t, (e) => { if (e.isTrusted) dropHold(); }, { capture: true, passive: true, once: true })); }, 250);
};
