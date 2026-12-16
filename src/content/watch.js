// One video at a time, and nothing playing off screen: per-element watching, sweep and observers.
import { nativePause } from './config.js';
import { S } from './state.js';
import { log, tag } from './log.js';
import { roots, scanRoots } from './shadow.js';
import { visibleFraction, boxOf } from './geometry.js';
import { isOffscreen, mayPauseOffscreen } from './policy.js';
import { isWindowed, windowedVideo } from './windowed.js';
import { settling, onPlay, ownedAt } from './ownership.js';
import { tellHasVideo, tellPlaying } from './frames.js';
import { autoplayBlockedNow } from './autoplay.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';

// ---- one video at a time, and nothing playing off screen -------------------
// Both rules are enforced on the video elements themselves (plus a slow sweep), not only on
// the single document listener: a video inside a shadow root, or one the page re-mounts, can
// otherwise slip past and leave two videos playing or one playing out of sight.
const watched = new Set(); // every video we have seen, pruned when it leaves the page
const playedAt = new WeakMap();
const isPlaying = (v) => !v.paused && !v.ended;
export const known = () => {
  for (const v of watched) if (!v.isConnected) watched.delete(v);
  return [...watched];
};
// The keeper is the windowed video, else the one played most recently.
export const keeper = () => {
  const vs = known().filter(isPlaying);
  if (!vs.length) return undefined;
  const w = windowedVideo();
  if (w && vs.includes(w)) return w;
  return vs.reduce((a, b) => ((playedAt.get(b) || 0) >= (playedAt.get(a) || 0) ? b : a));
};
export const soloSweep = () => {
  if (!enabled() || document.visibilityState !== 'visible') return;
  const k = keeper();
  if (!k) return;
  for (const v of known()) {
    if (v === k || !isPlaying(v) || isWindowed(v) || isLiveMedia(v)) continue;
    // A video you started keeps playing when another one starts on its own (X autoplays the next card); only a video you
    // start yourself takes over, and that is the play handler's job. The sweep only tidies videos nobody asked for.
    if (ownedAt.has(v) && !ownedAt.has(k)) continue;
    log('solo', { paused: tag(v), ct: +v.currentTime.toFixed(1), how: 'sweep' });
    nativePause.call(v);
  }
};
export const pauseIfOffscreen = (v, f) => {
  if (!isPlaying(v) || isWindowed(v) || settling(v) || isLiveMedia(v)) return;
  if (!isOffscreen(f) || !mayPauseOffscreen(boxOf(v), v)) return;
  log('offscreen', { visible: +f.toFixed(2), ct: +v.currentTime.toFixed(1), how: 'io' });
  nativePause.call(v);
};
const ratio = new WeakMap(); // last IntersectionObserver ratio: in a cross-origin embed it includes the page's own viewport
const io = 'IntersectionObserver' in window
  ? new IntersectionObserver((entries) => {
      for (const en of entries) {
        const v = en.target;
        const before = ratio.get(v);
        ratio.set(v, en.intersectionRatio);
        if (!isPlaying(v)) continue;
        // Only a video that is moving away is paused: one you started while it was half on screen (or taller than the window,
        // so never 80% visible) stays playing until you scroll it further out, as in 1.7.7.
        if (before === undefined || en.intersectionRatio >= before) continue;
        pauseIfOffscreen(v, Math.min(en.intersectionRatio, visibleFraction(v)));
      }
    }, { threshold: [0, 0.05, 0.15, 0.25, 0.3, 0.4, 0.5, 1] })
  : null;
// Every video the page has: observed for the off-screen rule and watched for `playing`, so a
// play fires the one-at-a-time rule even when the document listener cannot see it.
// Cheap by design: the page's own <video> elements plus the shadow roots we already track.
// Walking the whole document for shadow hosts (allVideos) is only done when the page changes.
export const watchVideos = (deep) => {
  const list = [...document.querySelectorAll('video')];
  for (const r of roots) if (r.host && r.host.isConnected) list.push(...r.querySelectorAll('video'));
  if (deep) { try { scanRoots(document); } catch (_) {} }
  for (const v of list) {
    if (watched.has(v) || isLiveMedia(v)) continue;
    watched.add(v);
    tellHasVideo();
    try { io && io.observe(v); } catch (_) {}
    // The page that scrolls an embed is its parent, so each play and pause is reported up (frames.js sweepFrames).
    ['playing', 'pause', 'ended', 'emptied'].forEach((t) => v.addEventListener(t, () => tellPlaying(known().some(isPlaying)), true));
    v.addEventListener('playing', () => {
      // X's re-mounted copy right after F/Esc is never the one you want: it must not become the keeper.
      if (S.settle.video && v !== S.settle.video && performance.now() < S.settle.until && S.settle.video.isConnected) return;
      if (autoplayBlockedNow(v)) return;
      playedAt.set(v, performance.now());
      onPlay({ target: v });
      // A video that starts playing while it is out of sight (an autoplay the site fires early) is paused again.
      if (!ownedAt.has(v)) pauseIfOffscreen(v, Math.min(ratio.has(v) ? ratio.get(v) : 1, visibleFraction(v)));
    }, true);
  }
};
export const installWatch = () => {
  watchVideos(true);
  let lastScan = 0;
  new MutationObserver(() => {
    watchVideos(false);
    if (performance.now() - lastScan < 1500) return;
    lastScan = performance.now();
    watchVideos(true);
  }).observe(document, { childList: true, subtree: true }); // `document`: <html> does not exist yet at document_start
  setInterval(() => watchVideos(false), 1500);
  setInterval(soloSweep, 700);
};
