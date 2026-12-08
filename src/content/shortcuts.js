// The keyboard shortcut table: one small function per key, run for the target video.
import { nativePause } from './config.js';
import { enterWindowed, leaveWindowed } from './windowed.js';
import { closeMedia } from './media.js';

const seek = (v, d) => { v.currentTime = Math.min(v.duration || Infinity, Math.max(0, v.currentTime + d)); };
const vol = (v, d) => { v.volume = Math.min(1, Math.max(0, v.volume + d)); v.muted = v.volume === 0; };
const rate = (v, d) => { v.playbackRate = Math.min(2, Math.max(0.25, Math.round((v.playbackRate + d) * 4) / 4)); };

// Each entry gets (v, key, ctx); ctx.win is whether v is the windowed video.
// f/F and Escape return the new `handled`; every other key leaves it true, exactly as the
// old switch did (see RETURNS).
const fullscreen = (v, key, ctx) => {
  // Start an unplayed video before expanding: some players (sotwe) re-render on a
  // surface click and yank the <video> back out of the windowed overlay.
  if (!ctx.win) {
    v.muted = false; // X autoplays muted; expanding it means you want to hear it
    if (v.volume === 0) v.volume = 1;
    if (v.paused) v.play().catch(() => {});
  }
  return ctx.win ? leaveWindowed() : enterWindowed(v);
};
const escape = (v, key, ctx) => (ctx.win ? leaveWindowed() : closeMedia());
const playPause = (v) => { if (v.paused) v.play().catch(() => {}); else nativePause.call(v); };
const back10 = (v) => seek(v, -10);
const fwd10 = (v) => seek(v, 10);
// M makes the video audible, not just "not muted": players mute either with muted=true or a
// volume of 0, and X re-asserts muted right after a key press, so restore the last real volume
// and hold it for a moment against the site's own handler.
const mute = (v) => {
  if (!v.muted && v.volume > 0) {
    if (v.volume > 0) v.dataset.xvkVol = String(v.volume);
    v.muted = true;
    return;
  }
  const want = Number(v.dataset.xvkVol) || 1;
  v.muted = false;
  if (!(v.volume > 0)) v.volume = want;
  if (v.xvkHold) return;
  v.xvkHold = true;
  const until = performance.now() + 400;
  const hold = () => {
    if (performance.now() > until) {
      v.removeEventListener('volumechange', hold);
      v.xvkHold = false;
      return;
    }
    if (v.muted) v.muted = false;
    if (!(v.volume > 0)) v.volume = want;
  };
  v.addEventListener('volumechange', hold);
};

const TABLE = {
  f: fullscreen, F: fullscreen,
  Escape: escape,
  ' ': playPause, k: playPause, K: playPause,
  j: back10, J: back10,
  l: fwd10, L: fwd10,
  ArrowLeft: (v) => seek(v, -5),
  ArrowRight: (v) => seek(v, 5),
  Home: (v) => { v.currentTime = 0; },
  End: (v) => { if (isFinite(v.duration)) v.currentTime = v.duration; },
  ArrowUp: (v) => vol(v, 0.05),
  ArrowDown: (v) => vol(v, -0.05),
  m: mute, M: mute,
  '<': (v) => rate(v, -0.25),
  '>': (v) => rate(v, 0.25),
  ',': (v) => { if (v.paused) seek(v, -1 / 30); },
  '.': (v) => { if (v.paused) seek(v, 1 / 30); },
};
const RETURNS = new Set(['f', 'F', 'Escape']);

export const handleShortcut = (v, key, ctx) => {
  let handled = true;
  if (Object.prototype.hasOwnProperty.call(TABLE, key)) {
    const r = TABLE[key](v, key, ctx);
    if (RETURNS.has(key)) handled = r;
  } else if (/^[0-9]$/.test(key) && isFinite(v.duration)) v.currentTime = (Number(key) / 10) * v.duration;
  else handled = false;
  return handled;
};
