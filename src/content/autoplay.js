// No autoplay: a video starts only when you ask for it (Alex, 2026-12-08). Everywhere except X
// and YouTube: a feed scrolling past a RedGifs embed (or Reddit's own player) must stay still
// until you click it. Two hooks, because players start in two ways: HTMLMediaElement.play()
// (intercepted, so nothing ever sounds) and an autoplay attribute / src autostart (the `play`
// event fires without a play() call, so the backstop pauses it there).
import { nativePause, onX, onYouTube } from './config.js';
import { log, tag } from './log.js';
import { allVideos } from './shadow.js';
import { within, boxOf } from './geometry.js';
import { videoUnderPointer, targetVideo } from './targeting.js';

const ALLOW_MS = 2500; // a click or key this long before play() = you asked for it
const allowAt = new WeakMap(); // video -> time you asked it to play

// X and YouTube are left alone: both autoplay by design and X's player is the site we exist for.
export const autoplayBlocked = () => !onX && !onYouTube;
const allowed = (v) => performance.now() - (allowAt.get(v) || -1e9) < ALLOW_MS;
// A video you are watching plays on: a blocked check happens only when something asks it to play.
export const autoplayBlockedNow = (v) => autoplayBlocked() && !allowed(v);
export const allowPlay = (v) => { if (v) allowAt.set(v, performance.now()); };
// A key or the expand button asked this video to play. Ask, and if the browser refuses for want
// of a click on its frame (an embed you have not clicked into), start it muted: a muted play is
// always allowed, so the key still plays the video instead of only expanding it.
export const playOrMuted = (v) => {
  if (!v) return;
  allowPlay(v);
  try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
  setTimeout(() => {
    if (!v.isConnected || !v.paused || v.ended) return;
    v.muted = true;
    allowPlay(v);
    try { const p = v.play(); if (p && p.catch) p.catch(() => {}); } catch (_) {}
    log('play-muted', { tag: tag(v), ct: +v.currentTime.toFixed(1) });
  }, 300);
};

// The pointer is over a video (or its player box) with something else laid on top of it, which is
// how RedGifs' overlays and Reddit's play button sit: hit-test, then fall back to the box.
const videoAt = (x, y) => {
  const vs = allVideos();
  for (const el of document.elementsFromPoint(x, y)) {
    const v = vs.find((w) => within(w, el));
    if (v) return v;
  }
  return vs.find((w) => {
    const r = boxOf(w);
    return r.width > 0 && x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
  });
};
const onPointer = (e) => {
  if (!e.isTrusted || e.clientX < 0) return;
  const v = videoAt(e.clientX, e.clientY);
  if (v && allowed(v) === false) log('autoplay-allow', { tag: tag(v) });
  allowPlay(v);
};
const PLAY_KEYS = /^( |Spacebar|k|K|f|F|Enter)$/;
const onKey = (e) => { if (e.isTrusted && PLAY_KEYS.test(e.key)) allowPlay(targetVideo()); };
export const installAutoplay = () => {
  if (!autoplayBlocked()) return;
  const play = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () {
    try {
      if (this instanceof HTMLVideoElement && autoplayBlockedNow(this)) {
        log('autoplay', { tag: tag(this), ct: +this.currentTime.toFixed(1), how: 'play' });
        return Promise.resolve();
      }
    } catch (_) {}
    return play.apply(this, arguments);
  };
  document.addEventListener('play', (e) => {
    const v = e.target;
    if (!(v instanceof HTMLVideoElement) || !autoplayBlockedNow(v)) return;
    log('autoplay', { tag: tag(v), ct: +v.currentTime.toFixed(1), how: 'event' });
    nativePause.call(v);
  }, true);
  ['pointerdown', 'pointerup', 'click'].forEach((t) => addEventListener(t, onPointer, true));
  addEventListener('keydown', onKey, true);
};
