// The HTMLMediaElement.prototype.pause wrapper (x.com / twitter.com only; measured against X's player).
import { nativePause, onX, USER_PAUSE_MS, MIN_VISIBLE } from './config.js';
import { S } from './state.js';
import { log } from './log.js';
import { ownedAt, settling } from './ownership.js';
import { inputWasOnPlayer, visibleFraction } from './geometry.js';
import { isWindowed } from './windowed.js';
import { extActive } from './input.js';
import { enabled } from './enable.js';

// ---- the guard (x.com / twitter.com only; measured against X's player) ----
export const installGuard = () => {
  if (!onX) return;
  HTMLMediaElement.prototype.pause = function () {
    try {
      if (!enabled()) return nativePause.apply(this, arguments);
      if (this instanceof HTMLVideoElement && !this.ended && this.isConnected) {
        const now = performance.now();
        const started = ownedAt.get(this);
        const userWantsPause =
          started !== undefined &&
          S.lastInputAt > started &&
          now - S.lastInputAt < USER_PAUSE_MS &&
          inputWasOnPlayer(this);
        const win = isWindowed(this);
        const ext = extActive(now);
        const drop =
          win || ext || settling(this) || (started !== undefined && !userWantsPause && visibleFraction(this) >= MIN_VISIBLE);
        const tear = drop && !win && !settling(this) && (new Error().stack || '').includes('teardown');
        log('pause', { ct: +this.currentTime.toFixed(1), drop: drop && !tear, win, ext, owned: started !== undefined, user: userWantsPause, tear });
        if (drop && !tear) {
          if (ext) S.extLast = now;
          return;
        }
      }
    } catch (_) {}
    return nativePause.apply(this, arguments);
  };
};
