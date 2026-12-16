// Expanding a video makes it the only one playing on the whole page, carousels and embeds included.
import { nativePause } from './config.js';
import { allVideos } from './shadow.js';
import { log, tag } from './log.js';
import { ownedAt } from './ownership.js';
import { isWindowed } from './windowed.js';
import { isLiveMedia } from './live.js';
import { enabled } from './enable.js';
import { iframeOf } from './frames.js';

// Pause every video in this document except `keep`. With `spare`, a video you started or the expanded one is left
// alone (a video that began on its own, like an autoplay, must never stop what you are watching).
export const pauseOthers = (keep, spare) => {
  if (!enabled()) return;
  allVideos().forEach((o) => {
    if (o === keep || o.paused || o.ended || isLiveMedia(o)) return;
    if (spare && (ownedAt.has(o) || isWindowed(o))) return;
    log('solo', { paused: tag(o), ct: +o.currentTime.toFixed(1), how: 'expand' });
    nativePause.call(o);
  });
};

const frames = () => [...document.querySelectorAll('iframe')];
const post = (w, msg) => { try { w.postMessage(msg, '*'); } catch (_) {} };

// A video was expanded here: pause the rest of this page, every sibling frame, and the
// pages above (a RedGifs embed sits beside other embeds and the feed's own players).
// `own` false = the video started on its own, so videos you started or expanded are spared.
export const soloEverywhere = (keep, own = true) => {
  pauseOthers(keep, !own);
  if (window !== window.top) post(window.parent, { xvk: 'solo-up', own });
  for (const f of frames()) if (f.contentWindow) post(f.contentWindow, { xvk: 'solo-down', own });
};

// Messages from the other side of a frame boundary.
export const onSoloMessage = (e, d) => {
  if (d.xvk === 'solo-down' && e.source === window.parent) {
    pauseOthers(null, d.own === false);
    for (const f of frames()) if (f.contentWindow) post(f.contentWindow, { xvk: 'solo-down', own: d.own });
    return true;
  }
  if (d.xvk === 'solo-up' && iframeOf(e.source)) {
    pauseOthers(null, d.own === false);
    if (window !== window.top) post(window.parent, { xvk: 'solo-up', own: d.own });
    for (const f of frames()) if (f.contentWindow && f.contentWindow !== e.source) post(f.contentWindow, { xvk: 'solo-down', own: d.own });
    return true;
  }
  return false;
};
