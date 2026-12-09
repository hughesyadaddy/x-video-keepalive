// Iframe windowed fullscreen: tell the parent, grow/shrink iframes, handle xvk frame/key messages.
import { lockScroll } from './scroll.js';
import { toTop, release } from './toplayer.js';
import { leaveWindowed, enterWindowed, isWindowed, windowedVideo } from './windowed.js';
import { closeMedia } from './media.js';
import { videoUnderPointer, targetVideo } from './targeting.js';
import { allVideos, roots } from './shadow.js';
import { visibleFraction } from './geometry.js';
import { MIN_VISIBLE, inFrame } from './config.js';
import { S } from './state.js';
import { onSoloMessage } from './solo.js';
import { handleShortcut } from './shortcuts.js';
import { allowPlay } from './autoplay.js';

// ---- videos inside iframes (RedGifs and other embeds) --------------------------------
// This script runs in every frame. Windowed inside an iframe only fills the iframe, so the
// frame tells its parent, which stretches that iframe over its own viewport (and so on up to
// the top page). Leaving puts every iframe back exactly as it was.
export const tellParent = (on) => { if (inFrame) try { parent.postMessage({ xvk: 'frame', on }, '*'); } catch (_) {} };
export const videoFrames = new WeakSet(); // iframe elements that told us they hold a video
export const tellHasVideo = () => { if (inFrame) try { parent.postMessage({ xvk: 'hasvideo' }, '*'); } catch (_) {} };
export const grown = new Map(); // iframe element -> its original style attribute
export const iframeOf = (w) => {
  const hits = [...document.querySelectorAll('iframe')];
  for (const r of roots) if (r.host && r.host.isConnected) hits.push(...r.querySelectorAll('iframe'));
  return hits.find((f) => f.contentWindow === w);
};
const GROW = [['position', 'fixed'], ['inset', '0'], ['width', '100vw'], ['height', '100vh'], ['max-width', 'none'], ['max-height', 'none'], ['margin', '0'], ['border', '0'], ['z-index', '2147483647'], ['transform', 'none'], ['padding', '0'], ['overflow', 'visible']];
export const shrink = (f) => { if (!grown.has(f)) return; const st = grown.get(f); grown.delete(f); release(f); if (st === null) f.removeAttribute('style'); else f.setAttribute('style', st); };
// The iframe under the pointer, whether or not something is laid over it.
export const frameUnderPointer = () => {
  // The pointer is over an iframe that told us so: the page itself never sees pointer events there.
  if (S.ptrFrame && S.ptrFrame.isConnected) return S.ptrFrame;
  if (S.mx < 0) return undefined;
  const stack = document.elementsFromPoint(S.mx, S.my);
  for (const el of stack) if (el.tagName === 'IFRAME') return el;
  const frames = [document, ...[...roots].filter((r) => r.host && r.host.isConnected)];
  let best, area = 0;
  for (const root of frames) {
    for (const f of root.querySelectorAll('iframe')) {
      const r = f.getBoundingClientRect();
      if (r.width < 120 || r.height < 90) continue;
      if (S.mx < r.left || S.mx > r.right || S.my < r.top || S.my > r.bottom) continue;
      if (r.width * r.height <= area) continue;
      best = f; area = r.width * r.height;
    }
  }
  return best;
};
// A frame tells its parent when the pointer is inside it (pointer events never cross a frame boundary),
// so F and M typed on the page reach the video the pointer is over, with or without a link laid over it.
let ptrSent = false;
const tellPointer = (on) => { if (inFrame && on !== ptrSent) { ptrSent = on; try { parent.postMessage({ xvk: 'ptr', on }, '*'); } catch (_) {} } };
export const installFrames = () => {
  if (inFrame) {
    ['pointermove', 'mouseover', 'pointerdown'].forEach((t) => addEventListener(t, (e) => { if (e.isTrusted) tellPointer(true); }, { capture: true, passive: true }));
    document.addEventListener('mouseleave', () => tellPointer(false), { passive: true });
  }
  addEventListener('message', onMessage);
};
const onMessage = (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (onSoloMessage(e, d)) return;
  if (d.xvk === 'ptr') {
    const f = iframeOf(e.source);
    if (!f) return;
    S.ptrFrame = d.on ? f : null;
    if (inFrame) { ptrSent = false; tellPointer(!!d.on); } // and up again, for frames inside frames
    return;
  }
  if (d.xvk === 'hasvideo') {
    const f = iframeOf(e.source);
    if (f) videoFrames.add(f);
    tellHasVideo(); // and up again, for frames inside frames
  } else if (d.xvk === 'frame') {
    const f = iframeOf(e.source);
    if (!f) return;
    if (d.on) {
      if (!grown.has(f)) grown.set(f, f.getAttribute('style'));
      for (const [k, val] of GROW) f.style.setProperty(k, val, 'important');
      // Reddit's sidebar, recent-posts card and toasts sit in the top layer or above any z-index we can
      // set, so the stretched frame joins the top layer too, exactly like our own windowed box.
      toTop(f);
      lockScroll();
      document.documentElement.setAttribute('data-xvk-windowed', '');
      tellParent(true);
    } else {
      shrink(f);
      if (!grown.size) { if (!S.win) document.documentElement.removeAttribute('data-xvk-windowed'); tellParent(false); }
    }
  } else if (d.xvk === 'key' && e.source === window.parent && d.key === 'Escape') {
    if (S.win) leaveWindowed(); else if (S.overlay) closeMedia(); else grown.forEach((_, f) => { try { f.contentWindow.postMessage({ xvk: 'key', key: 'Escape' }, '*'); } catch (_) {} });
  } else if (d.xvk === 'key' && e.source === window.parent && typeof d.key === 'string') {
    // A key the top page forwarded because the pointer is over this frame or this frame is expanded.
    // It runs the same shortcut table as a key typed here, so F unmutes on expand and M toggles mute
    // exactly as on the page itself. The page laid its own link over this frame, so no pointer event
    // reached us: fall back to the video that is windowed, focused or visible.
    const v = windowedVideo() || videoUnderPointer() || targetVideo() || allVideos().find((x) => visibleFraction(x) >= MIN_VISIBLE);
    if (v) { if (v.paused && (d.key === 'f' || d.key === 'F') && !isWindowed(v)) { allowPlay(v); v.play().catch(() => {}); } handleShortcut(v, d.key, { win: isWindowed(v) }); }
  }
};
