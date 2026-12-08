// Expanding a video makes it the only one playing on the whole page, carousels and embeds included.
import { nativePause } from './config.js';
import { allVideos } from './shadow.js';
import { log, tag } from './log.js';

// Pause every video in this document except `keep`.
export const pauseOthers = (keep) => {
  allVideos().forEach((o) => {
    if (o === keep || o.paused || o.ended) return;
    log('solo', { paused: tag(o), ct: +o.currentTime.toFixed(1), how: 'expand' });
    nativePause.call(o);
  });
};

const frames = () => [...document.querySelectorAll('iframe')];
const post = (w, msg) => { try { w.postMessage(msg, '*'); } catch (_) {} };

// A video was expanded here: pause the rest of this page, every sibling frame, and the
// pages above (a RedGifs embed sits beside other embeds and the feed's own players).
export const soloEverywhere = (keep) => {
  pauseOthers(keep);
  if (window !== window.top) post(window.parent, { xvk: 'solo-up' });
  for (const f of frames()) if (f.contentWindow) post(f.contentWindow, { xvk: 'solo-down' });
};

// Messages from the other side of a frame boundary.
export const onSoloMessage = (e, d) => {
  if (d.xvk === 'solo-down' && e.source === window.parent) {
    pauseOthers(null);
    for (const f of frames()) if (f.contentWindow) post(f.contentWindow, { xvk: 'solo-down' });
    return true;
  }
  if (d.xvk === 'solo-up') {
    pauseOthers(null);
    if (window !== window.top) post(window.parent, { xvk: 'solo-up' });
    for (const f of frames()) if (f.contentWindow && f.contentWindow !== e.source) post(f.contentWindow, { xvk: 'solo-down' });
    return true;
  }
  return false;
};
