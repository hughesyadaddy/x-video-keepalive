// Which videos are yours: ownedAt, settling, and the one-at-a-time play rule.
import { nativePause, INPUT_BEFORE_PLAY_MS } from './config.js';
import { S } from './state.js';
import { log, tag } from './log.js';
import { allVideos, playHooks } from './shadow.js';
import { isWindowed, windowedVideo } from './windowed.js';
import { soloEverywhere } from './solo.js';
import { autoplayBlockedNow } from './autoplay.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';

export const ownedAt = new WeakMap(); // video -> time you started it
// Entering or leaving windowed makes X re-mount its player: a second <video> appears and
// starts playing from 0 within a second of your F/Esc. That play is X's, not yours, and must
// never pause the video you are watching (the old solo rule did, and so did the off-screen
// check on the original element). `settle` names the video that just moved.
export const settling = (v) => S.settle.video === v && performance.now() < S.settle.until;
export const onPlay = (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement)) return;
    if (!enabled()) return;
    if (isLiveMedia(v)) return;
    if (autoplayBlockedNow(v)) return; // no autoplay: never became playback
    const w = windowedVideo();
    log('play', { windowedExists: !!w, isWindowedOne: w === v, ct: +v.currentTime.toFixed(1) });
    if (S.settle.video && v !== S.settle.video && performance.now() < S.settle.until && S.settle.video.isConnected) {
      // X's re-mounted copy: silence it, keep the real one going.
      log('interloper', { ct: +v.currentTime.toFixed(1), subject: +S.settle.video.currentTime.toFixed(1), subjectPaused: S.settle.video.paused });
      nativePause.call(v);
      if (S.settle.video.paused && !S.settle.video.ended) S.settle.video.play().catch(() => {});
      return;
    }
    const yours = performance.now() - S.lastInputAt < INPUT_BEFORE_PLAY_MS;
    if (yours) ownedAt.set(v, performance.now());
    // One video at a time: a video that starts playing pauses every other one still
    // playing. On X that matters most (its media viewer keeps a side-panel video and the
    // previous slide going), and the old extension did it on every site.
    // The one exception: a video that started on its own (autoplay) never stops one you
    // started, or the windowed one.
    allVideos().forEach((o) => {
      if (o === v || o.paused || o.ended || isLiveMedia(o)) return;
      if (!yours && (ownedAt.has(o) || isWindowed(o))) return;
      log('solo', { paused: tag(o), ct: +o.currentTime.toFixed(1), yours });
      nativePause.call(o);
    });
    // And across frames: an embed (RedGifs) and the feed around it are separate documents, so a play in one
    // must stop the playing videos in the others too. Throttled so two pages that keep restarting each other settle.
    if (performance.now() - (lastSolo.get(v) || -1e9) > 400) { lastSolo.set(v, performance.now()); soloEverywhere(v, yours); }
};
const lastSolo = new WeakMap();
export const installOwnership = () => {
  document.addEventListener('play', onPlay, true);
  playHooks.push(onPlay);
};
