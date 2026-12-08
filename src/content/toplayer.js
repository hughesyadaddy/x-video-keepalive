// Top layer: join the windowed box and button to the browser top layer and keep them on top.
import { S } from './state.js';

// ---- top layer -----------------------------------------------------------
// A modal <dialog>, a site popover or anything else the page puts in the top layer paints
// above every z-index, however large. The top layer is the only place above it, so our box
// and button join it as manual popovers (no backdrop, no light dismiss), in that order.
const onTop = new Set();
export const toTop = (el) => {
  if (!el || onTop.has(el) || !el.isConnected) return;
  try { el.setAttribute('popover', 'manual'); el.showPopover(); onTop.add(el); } catch (_) {}
};
export const offTop = (el) => {
  if (!el || !onTop.has(el)) return;
  onTop.delete(el);
  try { if (el.matches(':popover-open')) el.hidePopover(); } catch (_) {}
};

// Anything the page puts in the top layer after our box paints over it (Reddit's header and
// menus do). Whenever a new top-layer element appears, our box is shown again, which moves it
// back to the very top without touching the video inside.
const seenTop = new WeakSet();
export const installTopGuard = () => {
  setInterval(() => {
    const b = (S.win && S.win.box) || (S.overlay && S.overlay.box);
    if (!b || !b.isConnected) return;
    let fresh = false;
    try {
      if (!b.matches(':popover-open')) { toTop(b); fresh = true; }
      const others = [...document.querySelectorAll(':popover-open, dialog:modal')].filter((e) => e !== b && !b.contains(e) && e !== S.btn);
      for (const o of others) if (!seenTop.has(o)) { seenTop.add(o); fresh = true; }
      if (fresh) {
        offTop(b);
        toTop(b);
        if (S.btn && S.btn.isConnected && S.btn.matches(':popover-open')) { offTop(S.btn); toTop(S.btn); }
      }
    } catch (_) {}
  }, 300);
};
