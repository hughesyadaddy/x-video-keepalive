// Pause/play trace for diagnosing "it paused by itself". Logging only, never changes behaviour.
// Every pause()/play() call (with its caller stack) and every pause/play/emptied/ended event goes
// into window.__xvkLog and is mirrored to the bridge, which keeps a copy in chrome.storage.local.
import { log, tag } from './log.js';
import { S } from './state.js';
import { isWindowed } from './windowed.js';

const seen = new WeakSet();
const lastCall = new WeakMap();
const stack = () => (new Error().stack || '').split('\n').slice(3, 9).map((s) => s.trim().replace(/^at /, '').replace(/chrome-extension:\/\/[a-z]+\//, 'ext/')).join(' < ');
const state = (v) => ({
  v: tag(v), ct: +v.currentTime.toFixed(1), muted: v.muted, rs: v.readyState, ended: v.ended,
  win: isWindowed(v), hold: !!v.xvkHold, vis: v.isConnected, w: Math.round(v.clientWidth), h: Math.round(v.clientHeight),
});
const onEvent = (e) => {
  const v = e.target;
  if (!(v instanceof HTMLMediaElement) || e.__xvkSeen) return;
  e.__xvkSeen = true;
  const t = performance.now();
  const call = lastCall.get(v);
  const how = call && t - call.t < 50 ? call.fn : 'none';
  log('ev:' + e.type, Object.assign(state(v), { by: e.type === 'pause' ? how : undefined, ms: call ? Math.round(t - call.t) : undefined, trusted: e.isTrusted }));
};
const watchEl = (v) => {
  if (seen.has(v)) return;
  seen.add(v);
  ['pause', 'play', 'emptied', 'ended', 'abort'].forEach((t) => v.addEventListener(t, onEvent, true));
};
export const installTrace = () => {
  ['pause', 'play'].forEach((fn) => {
    const orig = HTMLMediaElement.prototype[fn];
    HTMLMediaElement.prototype[fn] = function () {
      try {
        watchEl(this);
        lastCall.set(this, { fn, t: performance.now() });
        if (fn === 'pause' && !this.paused) log('call:pause', Object.assign(state(this), { stack: stack(), lastInputMs: Math.round(performance.now() - S.lastInputAt) }));
        if (fn === 'play' && this.paused) log('call:play', Object.assign(state(this), { stack: stack() }));
      } catch (_) {}
      return orig.apply(this, arguments);
    };
  });
  ['pause', 'play', 'emptied', 'ended', 'abort'].forEach((t) => addEventListener(t, onEvent, true));
};
