// Built-in windowed fullscreen: move a <video> into a fixed full-viewport box and back.
import { soloEverywhere } from './solo.js';
import { BOX_ID, SETTLE_MS } from './config.js';
import { S } from './state.js';
import { log } from './log.js';
import { upOne } from './shadow.js';
import { toTop, offTop } from './toplayer.js';
import { lockScroll, saveScroll, restoreScroll } from './scroll.js';
import { tellParent } from './frames.js';
import { setAudible, holdAudible, EXPAND_HOLD_MS } from './audio.js';

// ---- windowed fullscreen (built in) -------------------------------------
// The <video> moves into a fixed, full-viewport black box on <body>; a comment node marks
// its place so leaving puts it back exactly where it was. Moving a video pauses it, so a
// video that was playing is resumed. Native controls are switched on while windowed.
// Expanding always ends with the video playing: Chrome pauses a muted autoplay video that becomes
// audible without a gesture in its own frame, and some players (RedGifs) pause when their box
// changes size. For a moment after the expand, a pause is undone; your own pause cancels that.
let ensure = null;
export const stopEnsure = () => {
  if (!ensure) return;
  clearInterval(ensure.timer);
  ensure.video.removeEventListener('pause', ensure.fix);
  ensure = null;
};
const ensurePlaying = (v) => {
  stopEnsure();
  const fix = () => {
    if (!v.isConnected || v.ended || (S.win && S.win.video !== v)) return stopEnsure();
    if (v.paused) { log('ensure', { ct: +v.currentTime.toFixed(1) }); v.play().catch(() => {}); }
  };
  ensure = { video: v, fix };
  v.addEventListener('pause', fix);
  fix();
  ensure.timer = setInterval(fix, 100);
  setTimeout(() => { if (ensure && ensure.video === v) stopEnsure(); }, EXPAND_HOLD_MS);
};
// S.win: { video, box, holder, style, controls, wasPlaying }
export const isWindowed = (v) => !!S.win && S.win.video === v;
export const windowedVideo = () => (S.win && S.win.video.isConnected ? S.win.video : undefined);
const FIT = [
  ['position', 'static'], ['width', '100%'], ['height', '100%'], ['max-width', 'none'], ['max-height', 'none'],
  ['min-width', '0'], ['min-height', '0'], ['margin', '0'], ['top', 'auto'], ['left', 'auto'], ['right', 'auto'], ['bottom', 'auto'],
  ['object-fit', 'contain'], ['background', '#000'], ['display', 'block'],
];
export const applyFit = (v) => {
  for (const [k, val] of FIT) {
    if (v.style.getPropertyValue(k) !== val || v.style.getPropertyPriority(k) !== 'important') v.style.setProperty(k, val, 'important');
  }
  unrotate(v);
};
export const enterWindowed = (v) => {
  if (S.win || !v.parentNode || !document.body) return false;
  lockScroll();
  const box = document.createElement('div');
  box.id = BOX_ID;
  box.style.cssText = 'position:fixed!important;inset:0!important;z-index:2147483647!important;background:#000!important;display:block!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;' +
    // popover UA styles would otherwise shrink it to its content
    'width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important;';
  const holder = document.createComment('xvk');
  const scrolls = saveScroll(v);
  v.parentNode.insertBefore(holder, v);
  // Expanding means you want to hear it: X autoplays muted, and X mutes the remounted player again.
  // This is the only place that does it, so F, the button, a key forwarded into an iframe and an
  // expanded GIF all behave the same.
  setAudible(v);
  holdAudible(v, true, EXPAND_HOLD_MS, true);
  S.win = { video: v, box, holder, scrolls, style: v.getAttribute('style'), controls: v.controls, wasPlaying: !v.paused && !v.ended };
  S.extAt = performance.now();
  S.settle = { video: v, until: performance.now() + SETTLE_MS };
  // On <html>, not <body>: a transform/filter/contain on body would make `fixed` relative to it.
  // A modal <dialog> makes everything outside it inert (no clicks, no keys), so a video that
  // lives in one gets the box inside that dialog; anywhere else it goes on <html>.
  let mount = document.documentElement;
  for (let n = v; n; n = upOne(n)) { if (n.matches && n.matches('dialog:modal')) { mount = n; break; } }
  mount.appendChild(box);
  toTop(box);
  box.appendChild(v);
  v.controls = true;
  applyFit(v);
  styleWatch.observe(v, { attributes: true, attributeFilter: ['style'] });
  boxWatch.observe(box, { childList: true });
  document.documentElement.setAttribute('data-xvk-windowed', '');
  ensurePlaying(v);
  log('enter', { src: [v.videoWidth, v.videoHeight] });
  // The expanded video is the only one playing, whatever UI sits around it (a carousel, a sidebar
  // player, an embed in another frame).
  soloEverywhere(v);
  tellParent(true);
  return true;
};
export const leaveWindowed = () => {
  if (!S.win) return false;
  const { video: v, box, holder, style, controls, wasPlaying, scrolls } = S.win;
  S.win = null;
  stopEnsure();
  styleWatch.disconnect();
  boxWatch.disconnect();
  S.extAt = performance.now();
  S.settle = { video: v, until: performance.now() + SETTLE_MS };
  flat.delete(v);
  if (v.parentNode === box && holder.parentNode) holder.parentNode.insertBefore(v, holder);
  holder.remove();
  box.remove();
  offTop(S.btn);
  if (style === null) v.removeAttribute('style'); else v.setAttribute('style', style);
  v.controls = controls;
  document.documentElement.removeAttribute('data-xvk-windowed');
  restoreScroll(scrolls);
  if (wasPlaying && v.paused && v.isConnected) v.play().catch(() => {});
  log('leave', {});
  tellParent(false);
  return true;
};
// The site pulled the video out of our box (a re-render): clean up instead of leaving a black box.
const boxWatch = new MutationObserver(() => { if (S.win && S.win.video.parentNode !== S.win.box) { const { box, holder } = S.win; S.win = null; styleWatch.disconnect(); boxWatch.disconnect(); holder.remove(); box.remove(); document.documentElement.removeAttribute('data-xvk-windowed'); tellParent(false); } });
// X rotates some videos itself with an inline `transform: rotate(+-90deg) scale(1.005)` on
// the <video> (live streams follow the camera orientation and can change mid-stream).
// Windowed, that would turn the full-screen box into a cropped strip, so only the turn is
// dropped while windowed; X's own style is put back on leaving.
const flat = new WeakMap();
export const unrotate = (v) => {
  if (!isWindowed(v)) return;
  const val = v.style.getPropertyValue('transform');
  if (v.style.getPropertyPriority('transform') === 'important') return; // already ours
  const m = /rotate\((-?\d+)deg\)/.exec(val);
  if (!m || Number(m[1]) % 360 === 0) return;
  flat.set(v, [val, '']);
  v.style.setProperty('transform', val.replace(m[0], 'rotate(0deg)'), 'important');
  log('unrotate', { was: val });
};
// X rewrites the inline style on re-render (and when a stream's orientation changes):
// put our fit back.
const styleWatch = new MutationObserver(() => { if (S.win) applyFit(S.win.video); });

// Nothing to register: the observers above only start observing inside enterWindowed.
export const installWindowed = () => {};
