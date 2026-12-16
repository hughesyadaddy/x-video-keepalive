// A playing video that goes more than 70% off screen is paused: scroll and carousel triggers (policy.js decides).
import { nativePause } from './config.js';
import { S } from './state.js';
import { log } from './log.js';
import { allVideos } from './shadow.js';
import { within, visibleFraction, boxOf } from './geometry.js';
import { isOffscreen, mayPauseOffscreen } from './policy.js';
import { isWindowed } from './windowed.js';
import { settling } from './ownership.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';
import { scheduleSweep } from './frames.js';

// A playing video that goes more than 70% off screen is paused, except on YouTube and watch layouts (policy.js). Only
// your own scrolling, a click away from any video (a carousel's arrows) or a key we did
// not take can trigger this; never a tab switch, window blur or resize, so background
// playback is untouched.
let offscreenCheck = 0;
export const pauseOffscreen = () => {
  offscreenCheck = 0;
  if (!enabled() || document.visibilityState !== 'visible') return;
  allVideos().forEach((v) => {
    if (v.paused || v.ended || isWindowed(v) || isLiveMedia(v)) return;
    if (settling(v)) { scheduleOffscreenCheck(S.settle.until - performance.now() + 100); return; } // X is still re-rendering after F/Esc
    const f = visibleFraction(v);
    if (isOffscreen(f) && mayPauseOffscreen(boxOf(v), v)) {
      log('offscreen', { visible: +f.toFixed(2), ct: +v.currentTime.toFixed(1) });
      nativePause.call(v);
    }
  });
};
export const scheduleOffscreenCheck = (ms) => {
  if (!offscreenCheck) offscreenCheck = setTimeout(pauseOffscreen, ms || 150);
};
export const installOffscreen = () => {
  addEventListener('scroll', () => { scheduleOffscreenCheck(150); scheduleSweep(); }, { capture: true, passive: true });
  // Carousels (X's media viewer) move videos with a transform, not a scroll. A click that
  // lands outside every video (its arrows) is followed by a check once the slide settles.
  addEventListener(
    'pointerup',
    (e) => {
      if (!e.isTrusted) return;
      const hit = allVideos().some((v) => within(v, e.target));
      if (!hit) scheduleOffscreenCheck(700);
    },
    true
  );
};
