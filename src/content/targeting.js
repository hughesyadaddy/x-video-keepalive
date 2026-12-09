// Which video the pointer or a key press is about.
import { allVideos, hostsOf } from './shadow.js';
import { within, playerOf, boxOf, visibleFraction } from './geometry.js';
import { windowedVideo } from './windowed.js';
import { PLAYER, MIN_VISIBLE } from './config.js';
import { S } from './state.js';

export const videoUnderPointer = () => {
  if (S.mx < 0) return undefined;
  const vs = allVideos();
  // Hit-test first, so a video in a layer on top (X's media viewer) beats one behind it.
  for (const el of document.elementsFromPoint(S.mx, S.my)) {
    const v = vs.find((v) => within(v, el));
    if (v) return v;
  }
  // A dialog or modal on top (login, menus) that does not hold the video: the pointer is on it, not the video.
  const top = document.elementsFromPoint(S.mx, S.my)[0];
  const modal = top && top.closest && top.closest('dialog, [role="dialog"], [aria-modal="true"]');
  if (modal && !vs.some((v) => modal.contains(v) || within(v, modal))) return undefined;
  // Nothing hit: the biggest video actually on screen whose player box holds the pointer. A page often keeps a second <video>
  // for the same clip (X's media viewer, a preloaded card, a hidden copy); picking the first in document order could name a copy
  // you cannot see, and F then expanded a player sitting at a different time than the one you were looking at.
  const under = vs.filter((v) => {
    const r = boxOf(v);
    return r.width > 0 && S.mx >= r.left && S.mx <= r.right && S.my >= r.top && S.my <= r.bottom && visibleFraction(v) > 0;
  });
  under.sort((a, b) => visibleFraction(b) - visibleFraction(a));
  return under[0];
};

// Which video a key press is about: the windowed one, else the one under the pointer,
// else the one whose player has focus, else a playing one on screen.
export const targetVideo = () => {
  const vs = allVideos();
  const a = document.activeElement;
  return (
    windowedVideo() ||
    videoUnderPointer() ||
    vs.find((v) => a && (v.closest(PLAYER) || v).contains(a)) ||
    // Players that focus a wrapper around the <video> (xhamster's does): the
    // focused element is an ancestor of the video, not inside it.
    vs.find((v) => a && a !== document.body && a !== document.documentElement && (a.contains(v) || hostsOf(v).includes(a))) ||
    vs.find((v) => !v.paused && visibleFraction(v) >= MIN_VISIBLE)
  );
};
