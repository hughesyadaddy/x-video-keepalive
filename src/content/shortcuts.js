// The keyboard shortcut table: one small function per key, run for the target video.
import { nativePause } from './config.js';
import { enterWindowed, leaveWindowed } from './windowed.js';
import { closeMedia } from './media.js';
import { mute, fade, stopHold } from './audio.js';
import { allowPlay } from './autoplay.js';

const seek = (v, d) => { v.currentTime = Math.min(v.duration || Infinity, Math.max(0, v.currentTime + d)); };
const vol = (v, d) => fade(v, d);
const rate = (v, d) => { v.playbackRate = Math.min(2, Math.max(0.25, Math.round((v.playbackRate + d) * 4) / 4)); };

// Each entry gets (v, key, ctx); ctx.win is whether v is the windowed video.
// f/F and Escape return the new `handled`; every other key leaves it true, exactly as the
// old switch did (see RETURNS).
const fullscreen = (v, key, ctx) => {
  // Start an unplayed video before expanding: some players (sotwe) re-render on a
  // surface click and yank the <video> back out of the windowed overlay.
  if (!ctx.win) {
    if (v.paused) { allowPlay(v); v.play().catch(() => {}); }
  }
  return ctx.win ? leaveWindowed() : enterWindowed(v);
};
const escape = (v, key, ctx) => (ctx.win ? leaveWindowed() : closeMedia());
const playPause = (v) => { if (v.paused) { allowPlay(v); v.play().catch(() => {}); } else { stopHold(v); nativePause.call(v); } };
const back10 = (v) => seek(v, -10);
const fwd10 = (v) => seek(v, 10);
// M toggles what you hear; see audio.js for the hold that outlasts the site re-muting it.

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

// Keys the top page hands to an iframe whose video the pointer is over (focus stays out here).
export const isShortcut = (key) => Object.prototype.hasOwnProperty.call(TABLE, key) || /^[0-9]$/.test(key);

export const handleShortcut = (v, key, ctx) => {
  let handled = true;
  if (Object.prototype.hasOwnProperty.call(TABLE, key)) {
    const r = TABLE[key](v, key, ctx);
    if (RETURNS.has(key)) handled = r;
  } else if (/^[0-9]$/.test(key) && isFinite(v.duration)) v.currentTime = (Number(key) / 10) * v.duration;
  else handled = false;
  return handled;
};
