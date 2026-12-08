// Input tracking: last trusted input, text-field detection, pointer position, video-blur loop.
import { EXT_WINDOW_MS, EXT_ROLLING_MS } from './config.js';
import { S } from './state.js';
import { log, tag } from './log.js';

export const fieldLike = (t) =>
  !!t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) ||
    /^(textbox|searchbox|combobox)$/.test(t.getAttribute('role') || ''));
// Reddit and others put inputs inside shadow roots, where e.target is retargeted to the
// host. Look at the real target and the deepest focused element too.
export const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
export const isTextField = (t, e) => fieldLike(t) || fieldLike(deepActive()) ||
  !!(e && e.composedPath && e.composedPath().slice(0, 6).some(fieldLike));
const onInput = (e) => {
  if (!e.isTrusted) return;
  if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return;
  S.lastInputAt = performance.now();
  S.lastInputTarget = e.target;
  S.lastInputKey = e.type === 'keydown' ? e.key : '';
  S.extAt = 0;
};
export const extActive = (now) =>
  S.extAt !== 0 && (now - S.extAt < EXT_WINDOW_MS || now - S.extLast < EXT_ROLLING_MS);

// Any pointer event gives the position (a page that loads, or a tab you come back to, with the
// pointer already resting on a video sends mouseover/pointerover but no movement).
const track = (e) => { if (e.isTrusted && e.clientX >= 0) { S.ptrFrame = null; S.mx = e.clientX; S.my = e.clientY; } };

export const installInput = () => {
  ['pointerdown', 'pointerup', 'keydown'].forEach((t) => addEventListener(t, onInput, true));
  // Clicking a video's native controls moves keyboard focus into them, and Chrome then
  // consumes keys (Escape/Space/F...) before the page sees them. Never let a video keep focus;
  // our key handler covers everything those controls would have done.
  // (A periodic check rather than a focus event: Chrome does not reliably surface focus
  // changes that happen inside its own control shadow tree.)
  setInterval(() => {
    const a = document.activeElement;
    if (a instanceof HTMLVideoElement) {
      log('blur', { from: tag(a) });
      a.blur();
    }
  }, 250);

};

// Pointer position tracking. Registered later than installInput, in the original file order,
// so same-type capture listeners keep the order they had in the single-file version.
export const installPointerTracking = () => {
  // X stacks overlays on its videos, so the pointer never "hovers" the <video> itself;
  // track the pointer and pick the video whose box contains it when F is pressed.
  ['mousemove', 'pointermove', 'mouseover', 'pointerover', 'mousedown', 'pointerdown', 'mouseup', 'wheel', 'dragover'].forEach((t) =>
    addEventListener(t, track, { capture: true, passive: true }));
  // Pointer left the page (out through an edge): it is over no video. A mouseout with no
  // target into another element (shadow roots, iframes) does not count unless it is at the edge.
  addEventListener('mouseout', (e) => {
    if (!e.isTrusted || e.relatedTarget) return;
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth - 1 || e.clientY >= innerHeight - 1) { S.mx = -1; S.my = -1; }
  }, { capture: true, passive: true });
  document.addEventListener('mouseleave', () => { S.mx = -1; S.my = -1; }, { passive: true });
};
