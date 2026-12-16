// Constants and per-page facts. No side effects.
export const nativePause = HTMLMediaElement.prototype.pause;
export const INPUT_BEFORE_PLAY_MS = 1500; // input this long before `play` = you started it
export const USER_PAUSE_MS = 800; // input this long before pause() = you want it paused
export const EXT_WINDOW_MS = 3000; // X's pause burst after the player is resized by entering/leaving windowed
export const EXT_ROLLING_MS = 1500; // ...kept open while that burst keeps arriving
export const MIN_VISIBLE = 0.3; // under this a video is "off screen" for X's pause rule and key targeting
export const PAUSE_VISIBLE = 0.3; // a playing video with under this much still on screen (over 70% off) is paused
export const SETTLE_MS = 3500; // how long X's re-mounted copy is silenced after F/Esc
export const BOX_ID = 'xvk-windowed';
export const PLAYER = '[data-testid="videoPlayer"]';

// YouTube never pauses on scroll (Alex, 2026-12-05). Its own player and mini-player handle
// it: no scroll, carousel or button check pauses anything on any YouTube host or embed.
export const onYouTube = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(location.hostname);

// The X guard is on for x.com / twitter.com. Tests build with __FORCE_X__ so a local page can use it.
/* global __FORCE_X__ */
export const onX = (typeof __FORCE_X__ !== 'undefined' && __FORCE_X__) || /(^|\.)(x|twitter)\.com$/.test(location.hostname);

export const inFrame = window !== window.top;
