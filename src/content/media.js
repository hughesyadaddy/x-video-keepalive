// Expand an image, picture or canvas to fill the window (F on a picture), and find one under the pointer.
import { enterWindowed } from './windowed.js';
import { lockScroll, saveScroll, restoreScroll } from './scroll.js';
import { toTop, offTop } from './toplayer.js';
import { roots } from './shadow.js';
import { BOX_ID } from './config.js';
import { log, tag } from './log.js';
import { S } from './state.js';
import { updateBtn, hideBtn } from './button.js';

// F on an image (a GIF is an image), a picture element or a canvas fills the window the same
// way a video does. The original stays untouched in the page; a copy is shown, so nothing
// re-lays-out and leaving puts the page back exactly where it was.
// Only real pictures: big on screen and in pixels, not a round or square avatar, not an icon,
// emoji, logo or sprite. Anything small stays untouched so F never hijacks a profile picture.
const MIN_W = 240, MIN_H = 160, MIN_NATURAL = 300;
export const expandable = (el) => {
  if (!el || !el.isConnected || !el.getBoundingClientRect) return false;
  const r = el.getBoundingClientRect();
  if (r.width < MIN_W || r.height < MIN_H) return false;
  const ratio = r.width / r.height;
  if (ratio > 6 || ratio < 1 / 6) return false; // banners, dividers, sprite strips
  const img = el.tagName === 'IMG' ? el : el.tagName === 'PICTURE' ? el.querySelector('img') : null;
  if (!img || !(img.currentSrc || img.src)) return false;
  if (!img.complete || !img.naturalWidth) return false;
  if (Math.max(img.naturalWidth, img.naturalHeight) < MIN_NATURAL) return false; // tiny source blown up
  if (/\.svg(\?|$)/i.test(img.currentSrc || img.src) || /^data:image\/svg/.test(img.currentSrc || img.src)) return false;
  const hint = [img.alt, img.className && String(img.className), img.id, img.getAttribute('data-testid'), img.getAttribute('role'), img.closest('[data-testid]') && img.closest('[data-testid]').getAttribute('data-testid')].join(' ').toLowerCase();
  if (/avatar|profile|emoji|favicon|\bicon\b|logo|badge|thumb-?small|userpic/.test(hint)) return false;
  const rad = parseFloat(getComputedStyle(img).borderTopLeftRadius) || 0;
  if (rad >= Math.min(r.width, r.height) / 2 - 1 && Math.abs(ratio - 1) < 0.2) return false; // circle
  return true;
};
export const mediaUnderPointer = () => {
  if (S.mx < 0) return undefined;
  const stack = document.elementsFromPoint(S.mx, S.my);
  for (const el of stack) {
    if (el.tagName === 'VIDEO') return undefined; // the video path handles that one
    const m = el.closest ? el.closest('img,picture,canvas') : null;
    if (m && expandable(m)) return m;
  }
  // Feeds lay a link or a click-catcher over the picture, so the picture is not in the hit
  // test at all. Take the biggest picture whose box holds the pointer, as long as what is on top
  // is not a dialog or menu that has nothing to do with it.
  const top = stack[0];
  if (top && top.closest && top.closest('dialog,[role="dialog"],[aria-modal="true"],[role="menu"],nav,header')) return undefined;
  let best, area = 0;
  const hosts = [document, ...[...roots].filter((r) => r.host && r.host.isConnected)];
  for (const root of hosts) {
    for (const m of root.querySelectorAll('img,picture,canvas')) {
      const r = m.getBoundingClientRect();
      if (S.mx < r.left || S.mx > r.right || S.my < r.top || S.my > r.bottom) continue;
      if (r.width * r.height <= area || !expandable(m)) continue;
      best = m; area = r.width * r.height;
    }
  }
  return best;
};
export const openMedia = (el) => {
  if (S.win || S.overlay || !el || !document.documentElement) return false;
  if (el.tagName === 'VIDEO') return enterWindowed(el);
  const box = document.createElement('div');
  box.id = BOX_ID;
  box.style.cssText = 'position:fixed!important;inset:0!important;z-index:2147483647!important;background:#000!important;display:flex!important;align-items:center!important;justify-content:center!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important;';
  let node;
  try { node = el.tagName === 'CANVAS' ? null : el.cloneNode(true); } catch (_) { node = null; }
  if (!node) return false;
  if (node.tagName === 'IMG') {
    // Same pixels, sized by the window; an <img> in a <picture> keeps its source.
    node.removeAttribute('width');
    node.removeAttribute('height');
    // The copy is ours alone: no id (never a duplicate of the original in the page), no handlers or map.
    for (const a of ['id', 'usemap', 'ismap', 'onload', 'onerror', 'onclick', 'srcset', 'sizes']) node.removeAttribute(a);
    node.setAttribute('draggable', 'false');
    node.setAttribute('alt', '');
    if (el.currentSrc) node.src = el.currentSrc;
  }
  node.style.cssText = 'display:block!important;margin:0!important;max-width:none!important;max-height:none!important;width:100vw!important;height:100vh!important;object-fit:contain!important;position:static!important;transform:none!important;inset:auto!important;';
  box.appendChild(node);
  S.overlay = { el, box, scrolls: saveScroll(el) };
  lockScroll();
  document.documentElement.setAttribute('data-xvk-windowed', 'media');
  document.documentElement.appendChild(box);
  toTop(box);
  log('media-enter', { tag: tag(el) });
  return true;
};
export const closeMedia = () => {
  if (!S.overlay) return false;
  const { box, scrolls } = S.overlay;
  S.overlay = null;
  offTop(S.btn);
  offTop(box);
  box.remove();
  if (!S.win) document.documentElement.removeAttribute('data-xvk-windowed');
  restoreScroll(scrolls);
  hideBtn();
  log('media-leave', {});
  return true;
};
