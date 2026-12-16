// Iframe windowed fullscreen: tell the parent, grow/shrink iframes, handle xvk frame/key messages.
import { lockScroll } from './scroll.js';
import { toTop, release } from './toplayer.js';
import { leaveWindowed, enterWindowed, isWindowed, windowedVideo } from './windowed.js';
import { closeMedia } from './media.js';
import { videoUnderPointer, targetVideo } from './targeting.js';
import { allVideos, roots } from './shadow.js';
import { visibleFraction } from './geometry.js';
import { MIN_VISIBLE, inFrame, nativePause } from './config.js';
import { isOffscreen, mayPauseOffscreen } from './policy.js';
import { S } from './state.js';
import { onSoloMessage } from './solo.js';
import { handleShortcut } from './shortcuts.js';
import { playOrMuted } from './autoplay.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';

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
// Which iframes inside this page are playing. A frame posts `state` on every play and pause,
// because the page that scrolls an embed is its parent: the frame never sees that scroll, so on
// its own it cannot tell that it left the screen.
export const playingFrames = new Map();
export const tellPlaying = (on) => { if (inFrame) try { parent.postMessage({ xvk: 'state', playing: on }, '*'); } catch (_) {} };
// Stop what a scrolled-away embed was playing, and pass the message on to frames inside it.
export const pauseEmbed = (how) => {
  if (!enabled()) return;
  allVideos().forEach((v) => {
    if (v.paused || v.ended || isWindowed(v) || isLiveMedia(v)) return;
    log('offscreen', { visible: +visibleFraction(v).toFixed(2), ct: +v.currentTime.toFixed(1), how });
    nativePause.call(v);
  });
  playingFrames.forEach((on, f) => { if (on) try { f.contentWindow.postMessage({ xvk: 'pause' }, '*'); } catch (_) {} });
};
// The parent knows where each embed sits in its viewport, so it pauses one that scrolls away,
// exactly as it does for its own videos.
export const sweepFrames = () => {
  if (!enabled() || document.visibilityState !== 'visible') return;
  for (const [f, on] of [...playingFrames]) {
    if (!f.isConnected) { playingFrames.delete(f); continue; }
    if (!on) continue;
    const r = f.getBoundingClientRect();
    const area = r.width * r.height;
    if (!area) continue;
    const l = Math.max(r.left, 0), t = Math.max(r.top, 0);
    const rt = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
    const frac = (Math.max(0, rt - l) * Math.max(0, b - t)) / area;
    if (isOffscreen(frac) && mayPauseOffscreen(r, f)) {
      log('offscreen-frame', { visible: +frac.toFixed(2), how: 'parent' });
      try { f.contentWindow.postMessage({ xvk: 'pause' }, '*'); } catch (_) {}
    }
  }
};
let sweepAt = 0;
export const scheduleSweep = () => { if (!sweepAt) sweepAt = setTimeout(() => { sweepAt = 0; sweepFrames(); }, 150); };
// A frame tells its parent when the pointer is inside it (pointer events never cross a frame boundary),
// so F and M typed on the page reach the video the pointer is over, with or without a link laid over it.
let ptrSent = false;
let focusedFrame = null;
const tellPointer = (on) => { if (inFrame && on !== ptrSent) { ptrSent = on; try { parent.postMessage({ xvk: 'ptr', on }, '*'); } catch (_) {} } };
export const installFrames = () => {
  if (inFrame) {
    ['pointermove', 'mouseover', 'pointerdown'].forEach((t) => addEventListener(t, (e) => { if (e.isTrusted) tellPointer(true); }, { capture: true, passive: true }));
    document.addEventListener('mouseleave', () => tellPointer(false), { passive: true });
    addEventListener('mouseout', (e) => { if (!e.relatedTarget) tellPointer(false); }, { capture: true, passive: true });
  }
  addEventListener('message', onMessage);
  // Pointer events from the page itself mean the pointer is no longer inside the embed: give the focus back.
  addEventListener('pointermove', (e) => {
    if (!focusedFrame || !e.isTrusted || e.target === focusedFrame) return;
    const f = focusedFrame; focusedFrame = null;
    S.ptrFrame = null;
    try { if (document.activeElement === f) f.blur(); } catch (_) {}
  }, { capture: true, passive: true });
};
const onMessage = (e) => {
  const d = e.data;
  if (!d || typeof d !== 'object') return;
  if (onSoloMessage(e, d)) return;
  if (d.xvk === 'ptr' && typeof d.on === 'boolean') {
    const f = iframeOf(e.source);
    if (!f) return;
    S.ptrFrame = d.on ? f : null;
    // Keyboard focus follows the pointer into an embed. Chrome counts a real key press delivered inside a frame as the
    // click that lets that frame play with sound, and a key typed on the page never reaches it. With the frame focused,
    // F, Space and M go straight into the player, exactly as if you had clicked it first. It is only taken from the page
    // body (never from a text box) and handed back when the pointer leaves.
    try {
      const a = document.activeElement;
      if (d.on && (!a || a === document.body || a === document.documentElement)) { f.focus({ preventScroll: true }); focusedFrame = f; }
      else if (!d.on && focusedFrame === f) { if (document.activeElement === f) f.blur(); focusedFrame = null; }
    } catch (_) {}
    if (inFrame) { ptrSent = false; tellPointer(!!d.on); } // and up again, for frames inside frames
    return;
  }
  if (d.xvk === 'state' && typeof d.playing === 'boolean') {
    const f = iframeOf(e.source);
    if (f) playingFrames.set(f, !!d.playing);
    return;
  }
  if (d.xvk === 'pause') { if (iframeOf(e.source)) pauseEmbed('parent'); return; }
  if (d.xvk === 'hasvideo') {
    const f = iframeOf(e.source);
    if (f) videoFrames.add(f);
    tellHasVideo(); // and up again, for frames inside frames
  } else if (d.xvk === 'frame' && typeof d.on === 'boolean') {
    const f = iframeOf(e.source);
    if (!f || !videoFrames.has(f)) return; // only an embed that told us it holds a video may take over the page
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
  } else if (d.xvk === 'key' && e.source === window.parent && typeof d.key === 'string' && d.key.length < 20) {
    // A key the top page forwarded because the pointer is over this frame or this frame is expanded.
    // It runs the same shortcut table as a key typed here, so F unmutes on expand and M toggles mute
    // exactly as on the page itself. The page laid its own link over this frame, so no pointer event
    // reached us: fall back to the video that is windowed, focused or visible.
    const v = windowedVideo() || videoUnderPointer() || targetVideo() || allVideos().find((x) => visibleFraction(x) >= MIN_VISIBLE);
    if (v) { if (v.paused && (d.key === 'f' || d.key === 'F') && !isWindowed(v)) playOrMuted(v); handleShortcut(v, d.key, { win: isWindowed(v) }); }
  }
};
