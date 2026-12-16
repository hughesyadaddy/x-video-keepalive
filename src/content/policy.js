// The one place that decides whether a playing video that scrolled away gets paused.
// Every off-screen pause (the scroll check, the IntersectionObserver, an embed the parent page scrolls away) asks
// `mayPauseOffscreen` and compares with `isOffscreen`. Nothing else knows about YouTube or watch pages.
//
// Rule (Alex, 2026-12-16): a playing video is paused once more than 70% of it is off screen, EXCEPT
//   - on YouTube (its own player and mini-player handle scrolling), and
//   - on a "watch layout": one dominant player with a page of content under it (comments, description,
//     recommendations). There you scroll down to read while it keeps playing.
import { PAUSE_VISIBLE, onYouTube } from './config.js';
import { log } from './log.js';
import { allVideos } from './shadow.js';
import { enabled } from './enable.js';

// Watch layout thresholds, all relative to the scrolling viewport so one rule fits every window size.
export const WATCH = {
  minWidth: 0.5, // the player is at least half as wide as the viewport ...
  minArea: 0.25, // ... and covers at least a quarter of it ("takes up most of the screen")
  maxTop: 0.6, // it starts in the upper part of the page, not halfway down an article
  roomBelow: 0.35, // there is at least a third of a viewport of page left under it
  rivalArea: 0.5, // another player at least half its size means a feed, not a watch page
};

export const isOffscreen = (visibleFraction) => visibleFraction < PAUSE_VISIBLE;

const scrollable = (el) => {
  const cs = getComputedStyle(el);
  return /(auto|scroll|overlay)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 4;
};
// The element the box scrolls in: the nearest scrollable ancestor, else the document.
const scrollerOf = (el) => {
  for (let e = el.parentElement; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    if (scrollable(e)) return e;
  }
  return null;
};

// Does the page put content under this box that you would scroll down to read? `box` is the player's rectangle
// (a video's player box, or an iframe's); `self` is its element, which is never its own rival.
export const hasContentBelow = (box, self) => {
  try {
    const sc = scrollerOf(self);
    const root = document.scrollingElement || document.documentElement;
    const vw = sc ? sc.clientWidth : innerWidth;
    const vh = sc ? sc.clientHeight : innerHeight;
    const top0 = sc ? sc.getBoundingClientRect().top : 0;
    const scrollTop = sc ? sc.scrollTop : root.scrollTop;
    const height = sc ? sc.scrollHeight : root.scrollHeight;
    const absTop = box.top - top0 + scrollTop;
    const absBottom = box.bottom - top0 + scrollTop;
    const w = box.width, h = box.height;
    if (!vw || !vh || w < vw * WATCH.minWidth || w * h < vw * vh * WATCH.minArea) return false;
    if (absTop > vh * WATCH.maxTop) return false;
    if (height - absBottom < vh * WATCH.roomBelow) return false;
    // A feed of same-sized players (a narrow window makes every card "wide") is not a watch page.
    const mine = box.width * box.height;
    for (const o of allVideos()) {
      if (o === self || (self && self.contains && self.contains(o))) continue;
      const r = o.getBoundingClientRect();
      if (r.width * r.height >= mine * WATCH.rivalArea && !(r.top === box.top && r.left === box.left)) return false;
    }
    for (const f of document.querySelectorAll('iframe')) {
      if (f === self) continue;
      const r = f.getBoundingClientRect();
      if (r.width * r.height >= mine * WATCH.rivalArea && !(r.top === box.top && r.left === box.left)) return false;
    }
    return true;
  } catch (_) {
    return false;
  }
};

// May a video (or embed) in `box` be paused for being off screen right now?
export const mayPauseOffscreen = (box, self) => {
  if (!enabled() || onYouTube || document.visibilityState !== 'visible') return false;
  if (hasContentBelow(box, self)) {
    log('offscreen-skip', { why: 'watch-layout', w: Math.round(box.width), h: Math.round(box.height) });
    return false;
  }
  return true;
};
