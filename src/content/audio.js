// What the user hears: M's toggle and the brief hold that stops a site from re-muting.
// Players mute either with muted=true or with a volume of 0, and X re-asserts its own muted
// state right after a key press and again once an expanded player has remounted. The choice the
// user made last is held for a moment: the next press replaces the target and the window keeps
// running, so M pressed just after F is still enforced through X's remount.
const HOLD_MS = 350; // after M: beats the re-mute that follows the key press
// You have clicked or pressed a key inside this frame since it loaded: the browser allows it sound from then on.
const ALIVE = () => S.lastInputAt > 0;
export const EXPAND_HOLD_MS = Infinity; // after F: for as long as it is expanded (X remounts and mutes it, the card re-renders and pauses it); leaving or your own pause ends it
import { S } from './state.js';
import { inputWasOnPlayer } from './geometry.js';
import { USER_PAUSE_MS } from './config.js';
import { allowPlay } from './autoplay.js';
import { log, tag } from './log.js';
const volOf = (v) => Number(v.dataset.xvkVol) || (v.volume > 0 ? v.volume : 1);
export const stopHold = (v) => {
  const h = v.xvkHold;
  if (!h) return;
  clearInterval(h.timer);
  v.removeEventListener('volumechange', h.fix);
  v.removeEventListener('pause', h.fix);
  v.xvkHold = null;
};
export const setAudible = (v) => {
  if (!(v.volume > 0)) v.volume = volOf(v);
  v.muted = false;
};
export const holdAudible = (v, audible, ms, watchVol = false, play = false) => {
  const want = { muted: !audible, vol: volOf(v), watchVol, play };
  const until = Date.now() + ms;
  if (v.xvkHold) {
    v.xvkHold.want = want;
    if (until > v.xvkHold.until) v.xvkHold.until = until;
    v.xvkHold.fix();
    return;
  }
  const h = (v.xvkHold = { want, until });
  // Re-apply the moment the site flips it (volumechange), with a timer as the backstop.
  h.fix = (e) => {
    // A pause you asked for (space, K, a click on the picture or its control bar) ends the hold; any other pause is the site's.
    if (e && e.type === 'pause' && h.want.play && performance.now() - S.lastInputAt < USER_PAUSE_MS && !/^[fFmM]$|^Escape$/.test(S.lastInputKey || '') && inputWasOnPlayer(v)) { stopHold(v); return; }
    if (Date.now() > h.until || !v.isConnected) { stopHold(v); return; }
    if (v.muted !== h.want.muted) v.muted = h.want.muted;
    // Volume is only re-asserted where it is ours to assert (the expand, where we restored it):
    // a mute the site or the user makes with volume 0 stays theirs.
    if (h.want.watchVol && !h.want.muted && !(v.volume > 0)) v.volume = h.want.vol;
    // After the expand: playing. Chrome pauses a muted autoplay video the moment it is unmuted without a
    // gesture in its own frame (RedGifs), and players pause when their box resizes.
    // An embed you never clicked inside (a RedGifs player in a Reddit post) refuses a play with sound, or Chrome
    // pauses it again as soon as it is unmuted. Retrying that every 40ms never wins and leaves it stalled, so the
    // refusal turns the hold into a muted one: it plays, and M or a click inside the frame brings the sound.
    if (h.want.play && v.paused && !v.ended && !h.asking) {
      allowPlay(v);
      // Played with sound and paused again right away, three times in a row: the browser will not have it.
      const now = performance.now();
      h.tries = (h.tries || []).filter((t) => now - t < 1500);
      h.tries.push(now);
      if (h.tries.length > 3 && !h.want.muted) { h.asking = false; h.want.muted = true; h.autoMuted = true; v.muted = true; log('play-muted', { tag: tag(v), ct: +v.currentTime.toFixed(1), how: 'hold-loop' }); }
      h.asking = true;
      const back = () => { h.asking = false; };
      // Only a browser refusal (NotAllowedError: no click in this frame yet) turns the hold muted. Any other rejection is the
      // player aborting this play (the site paused or reloaded it), and muting there silenced videos that were fine.
      const refused = (e) => {
        back();
        if (v.xvkHold !== h || h.want.muted || !(e && e.name === 'NotAllowedError')) return;
        h.want.muted = true;
        h.autoMuted = true;
        v.muted = true;
        allowPlay(v);
        log('play-muted', { tag: tag(v), ct: +v.currentTime.toFixed(1), how: 'hold' });
        v.play().catch(() => {});
      };
      try { const p = v.play(); if (p && p.then) p.then(back, refused); else back(); } catch (e) { refused(e); }
    }
  };
  h.timer = setInterval(() => h.fix(), 40);
  v.addEventListener('volumechange', h.fix);
  v.addEventListener('pause', h.fix);
};
// M toggles what the user hears, from the state he can hear now (silent means make it audible),
// and the result is held briefly so a site cannot undo it.
export const mute = (v) => {
  const audible = !v.muted && v.volume > 0;
  if (audible) { v.dataset.xvkVol = String(v.volume); v.muted = true; }
  else setAudible(v);
  holdAudible(v, !audible, HOLD_MS);
};
// The user fading with the arrow keys takes over from any hold.
export const fade = (v, d) => {
  stopHold(v);
  v.volume = Math.min(1, Math.max(0, v.volume + d));
  v.muted = v.volume === 0;
};
