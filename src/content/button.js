// The expand button: a corner button on the video under the pointer that enters/leaves windowed fullscreen.
import { S } from './state.js';
import { windowedVideo, isWindowed, enterWindowed, leaveWindowed } from './windowed.js';
import { videoUnderPointer } from './targeting.js';
import { boxOf } from './geometry.js';
import { toTop, offTop } from './toplayer.js';
import { closeMedia } from './media.js';
import { allowPlay } from './autoplay.js';

// ---- expand button -------------------------------------------------------
// A small button in the top-right corner of the video under the pointer (and of the screen
// while windowed). Click it to enter or leave windowed fullscreen, same as F.
const NS = 'http://www.w3.org/2000/svg';
const makeBtn = () => {
  const b = document.createElement('div');
  b.id = 'xvk-btn';
  b.setAttribute('role', 'button');
  b.setAttribute('tabindex', '-1');
  b.style.cssText = 'box-sizing:border-box!important;position:fixed!important;z-index:2147483647!important;width:' + S.cfg.s + 'px!important;height:' + S.cfg.s + 'px!important;border-radius:8px!important;background:rgba(20,24,28,.78)!important;color:#fff!important;display:none!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;box-shadow:0 1px 6px rgba(0,0,0,.5)!important;margin:0!important;padding:0!important;border:1px solid rgba(255,255,255,.25)!important;transition:background .12s;';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '22');
  svg.setAttribute('height', '22');
  svg.style.cssText = 'display:block!important;pointer-events:none!important;';
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', '#fff');
  path.setAttribute('stroke-width', '2.4');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  b.appendChild(svg);
  b._path = path;
  b.addEventListener('mouseenter', () => { b.style.setProperty('background', 'rgba(224,64,120,.95)', 'important'); });
  b.addEventListener('mouseleave', () => { b.style.setProperty('background', 'rgba(20,24,28,.78)', 'important'); });
  // The site must never see this click (it would toggle play, open the post...).
  ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu'].forEach((t) =>
    b.addEventListener(t, (e) => { e.stopPropagation(); }, true));
  b.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
    if (!e.isTrusted) return;
    if (S.overlay) closeMedia();
    else if (S.win) leaveWindowed();
    else { const v = S.btnVideo; if (v && v.isConnected) { if (v.paused) { allowPlay(v); v.play().catch(() => {}); } enterWindowed(v); } }
    hideBtn();
    updateBtn();
  }, true);
  return b;
};
let btnRaf = 0;
const EXPAND = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
const SHRINK = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';
export const hideBtn = () => { if (S.btn) S.btn.style.setProperty('display', 'none', 'important'); S.btnVideo = null; };
// Put the button on an expanded image or GIF. It lives inside the overlay box, in the top layer.
const place = (btn, r) => {
  // Corner, size and margins as in the old extension: 0 top right, 1 top left, 2 bottom right,
  // 3 bottom left, 4 top center, 5 bottom center, 6 right middle, 7 left middle.
  const z = S.cfg.s, H = S.cfg.h, V = S.cfg.v;
  const L = Math.max(r.left, 0), R = Math.min(r.right, innerWidth), T = Math.max(r.top, 0), B = Math.min(r.bottom, innerHeight);
  const cx = (L + R) / 2 - z / 2 + H, cy = (T + B) / 2 - z / 2 - V;
  const at = [[T + V, R - H - z], [T + V, L + H], [B - V - z, R - H - z], [B - V - z, L + H], [T + V, cx], [B - V - z, cx], [cy, R - H - z], [cy, L + H]][S.cfg.p] || [T + V, R - H - z];
  btn.style.setProperty('width', z + 'px', 'important');
  btn.style.setProperty('height', z + 'px', 'important');
  btn.style.setProperty('top', at[0] + 'px', 'important');
  btn.style.setProperty('left', at[1] + 'px', 'important');
  btn.style.setProperty('display', 'flex', 'important');
};
const showShrinkOnMedia = () => {
  if (!S.cfg.e) return hideBtn();
  if (!S.btn) S.btn = makeBtn();
  const btn = S.btn;
  const home = S.overlay.box;
  if (btn.parentNode !== home || home.lastChild !== btn) { offTop(btn); home.appendChild(btn); }
  S.btnVideo = null;
  btn._path.setAttribute('d', SHRINK);
  btn.setAttribute('aria-label', 'Leave expanded view');
  btn.title = 'Leave expanded view (F or Esc)';
  place(btn, { top: 0, right: innerWidth, left: 0, bottom: innerHeight });
  toTop(btn);
};
export const updateBtn = () => {
  btnRaf = 0;
  if (!document.documentElement || document.fullscreenElement || !S.cfg.e) return hideBtn();
  // An expanded image or GIF gets the same shrink icon a windowed video has. A normal picture
  // never gets a hover button; F is its only way in.
  if (S.overlay && !S.win) return showShrinkOnMedia();
  const v = windowedVideo() || videoUnderPointer();
  const r = v && (isWindowed(v) ? { top: 0, right: innerWidth, left: 0, width: innerWidth, height: innerHeight } : boxOf(v));
  if (!v || r.width < 200 || r.height < 110 || r.bottom < 0 || r.top > innerHeight) return hideBtn();
  if (!S.btn) S.btn = makeBtn();
  const btn = S.btn;
  const home = (S.win && S.win.box.parentNode) || document.documentElement;
  if (!btn.isConnected || (S.win && btn.parentNode !== home)) { offTop(btn); home.appendChild(btn); }
  else if (S.win && home.lastChild !== btn) { offTop(btn); home.appendChild(btn); }
  S.btnVideo = v;
  btn._path.setAttribute('d', isWindowed(v) ? SHRINK : EXPAND);
  btn.setAttribute('aria-label', isWindowed(v) ? 'Leave windowed fullscreen' : 'Windowed fullscreen');
  btn.title = isWindowed(v) ? 'Leave windowed fullscreen (F or Esc)' : 'Windowed fullscreen (F)';
  // Corner, size and margins as in the old extension: 0 top right, 1 top left, 2 bottom right,
  // 3 bottom left, 4 top center, 5 bottom center, 6 right middle, 7 left middle.
  const z = S.cfg.s, H = S.cfg.h, V = S.cfg.v;
  const L = Math.max(r.left, 0), R = Math.min(r.right, innerWidth), T = Math.max(r.top, 0), B = Math.min(r.bottom, innerHeight);
  const cx = (L + R) / 2 - z / 2 + H, cy = (T + B) / 2 - z / 2 - V;
  const at = [[T + V, R - H - z], [T + V, L + H], [B - V - z, R - H - z], [B - V - z, L + H], [T + V, cx], [B - V - z, cx], [cy, R - H - z], [cy, L + H]][S.cfg.p] || [T + V, R - H - z];
  btn.style.setProperty('width', z + 'px', 'important');
  btn.style.setProperty('height', z + 'px', 'important');
  btn.style.setProperty('top', at[0] + 'px', 'important');
  btn.style.setProperty('left', at[1] + 'px', 'important');
  btn.style.setProperty('display', 'flex', 'important');
  // Above the windowed box (and above any top-layer UI the page opened) while windowed.
  if (isWindowed(v)) toTop(btn); else offTop(btn);
};
export const queueBtn = () => { if (!btnRaf) btnRaf = requestAnimationFrame(updateBtn); };

export const installButton = () => {
  // Settings from bridge.js (same ones the old Windowed Fullscreen extension had): on/off per
  // site, and the button's corner, size and margins.
  document.addEventListener('xvk-config', (e) => { try { Object.assign(S.cfg, JSON.parse(e.detail)); } catch (_) {} });
  document.dispatchEvent(new Event('xvk-hello'));
  ['mousemove', 'pointermove', 'mouseover', 'scroll', 'resize'].forEach((t) => addEventListener(t, queueBtn, { capture: true, passive: true }));
  addEventListener('mouseout', (e) => { if (!e.relatedTarget && (S.mx < 0)) hideBtn(); }, { capture: true, passive: true });
  setInterval(() => { if (S.btn && S.btn.style.display !== 'none') queueBtn(); }, 500);
};
