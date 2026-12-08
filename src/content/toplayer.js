// Top layer: join the windowed box and button to the browser top layer and keep them on top.
import { S } from './state.js';
import { grown } from './frames.js';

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

// Leave the top layer and drop the popover attribute. A [popover] that is not open is display:none,
// so an element that goes back to the page (an iframe we stretched) must not keep the attribute.
export const release = (el) => {
  offTop(el);
  try { el.removeAttribute('popover'); } catch (_) {}
};

// Anything the page puts in the top layer after our box paints over it (Reddit's header and
// menus do). Whenever a new top-layer element appears, our box is shown again, which moves it
// back to the very top without touching the video inside.
const seenTop = new WeakSet();
export const installTopGuard = () => {
  setInterval(() => {
    // An iframe stretched over the page (a RedGifs embed) is raised the same way as our own box.
    for (const f of grown.keys()) {
      if (!f.isConnected) continue;
      try { if (!f.matches(':popover-open')) toTop(f); } catch (_) {}
    }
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
