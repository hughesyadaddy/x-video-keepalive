// Our own control bar for the windowed video: one slim transparent row at the bottom of the
// box. Play and mute sit on the left, the timeline runs across the middle, the time and the
// exit button sit on the right. Chrome's native bar is switched off while windowed (it stacks
// the timeline in a second row under the buttons and paints a full-width dark gradient behind
// it), so there is no colour behind these controls and no tall bottom band.
import { S } from './state.js';
import { nativePause } from './config.js';
import { playOrMuted } from './autoplay.js';
import { stopHold } from './audio.js';
import { leaveWindowed } from './windowed.js';
import { isLiveMedia } from './live.js';
import { log } from './log.js';

export const BAR_ID = 'xvk-ctl';
const NS = 'http://www.w3.org/2000/svg';
const ICON = {
  play: 'M8 5v14l11-7z',
  pause: 'M6 5h4v14H6zM14 5h4v14h-4z',
  sound: 'M4 9v6h4l5 4V5L8 9H4z',
  mute: 'M4 9v6h4l3 2.4v-10.8L8 9H4z',
  exit: 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5',
};
const SHADOW = '0 1px 3px rgba(0,0,0,.85)';
const fmt = (t) => {
  t = Math.max(0, Math.floor(t || 0));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? h + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0') : m + ':' + String(s).padStart(2, '0');
};

const icon = (d, filled) => {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '20');
  svg.setAttribute('height', '20');
  svg.style.cssText = 'display:block!important;pointer-events:none!important;';
  const p = document.createElementNS(NS, 'path');
  p.setAttribute('d', d);
  if (filled) p.setAttribute('fill', '#fff');
  else { p.setAttribute('fill', 'none'); p.setAttribute('stroke', '#fff'); p.setAttribute('stroke-width', '2.2'); p.setAttribute('stroke-linecap', 'round'); p.setAttribute('stroke-linejoin', 'round'); }
  svg.appendChild(p);
  return svg;
};

const button = (label) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-label', label);
  b.title = label;
  b.style.cssText = 'all:unset!important;box-sizing:border-box!important;display:flex!important;align-items:center!important;justify-content:center!important;flex:0 0 auto!important;width:28px!important;height:28px!important;padding:0!important;margin:0!important;background:transparent!important;border:0!important;border-radius:6px!important;cursor:pointer!important;opacity:.85!important;filter:drop-shadow(' + SHADOW + ')!important;color:#fff!important;';
  b.addEventListener('mouseenter', () => b.style.setProperty('opacity', '1', 'important'));
  b.addEventListener('mouseleave', () => b.style.setProperty('opacity', '.85', 'important'));
  return b;
};

// Build the bar inside the windowed box and wire it to the video. Returns the bar element.
export const mountControls = (box, v) => {
  const bar = document.createElement('div');
  bar.id = BAR_ID;
  bar.style.cssText = 'box-sizing:border-box!important;position:absolute!important;left:0!important;right:0!important;bottom:0!important;height:40px!important;display:flex!important;align-items:center!important;gap:8px!important;padding:0 12px!important;margin:0!important;background:transparent!important;border:0!important;z-index:2!important;pointer-events:auto!important;font:500 12px/1 system-ui,-apple-system,Segoe UI,Roboto,sans-serif!important;color:#fff!important;user-select:none!important;-webkit-user-select:none!important;';

  const play = button('Play/Pause (Space)');
  const playIcon = icon(ICON.pause, true);
  play.appendChild(playIcon);
  const mute = button('Mute (M)');
  const muteIcon = icon(ICON.sound, true);
  mute.appendChild(muteIcon);

  const seek = document.createElement('div');
  seek.setAttribute('role', 'slider');
  seek.setAttribute('aria-label', 'Seek');
  seek.style.cssText = 'flex:1 1 auto!important;min-width:40px!important;height:28px!important;display:flex!important;align-items:center!important;position:relative!important;cursor:pointer!important;touch-action:none!important;background:transparent!important;padding:0!important;margin:0 4px!important;';
  const track = document.createElement('div');
  track.style.cssText = 'position:relative!important;width:100%!important;height:3px!important;border-radius:2px!important;background:rgba(255,255,255,.32)!important;box-shadow:' + SHADOW + '!important;';
  const fill = document.createElement('div');
  fill.style.cssText = 'position:absolute!important;left:0!important;top:0!important;bottom:0!important;width:0%!important;border-radius:2px!important;background:#fff!important;pointer-events:none!important;';
  const thumb = document.createElement('div');
  thumb.style.cssText = 'position:absolute!important;top:50%!important;left:0%!important;width:10px!important;height:10px!important;margin:0!important;border-radius:50%!important;background:#fff!important;transform:translate(-50%,-50%)!important;box-shadow:' + SHADOW + '!important;pointer-events:none!important;';
  track.append(fill, thumb);
  seek.appendChild(track);

  const time = document.createElement('span');
  time.style.cssText = 'flex:0 0 auto!important;min-width:72px!important;text-align:right!important;white-space:nowrap!important;font-variant-numeric:tabular-nums!important;text-shadow:' + SHADOW + '!important;color:#fff!important;background:transparent!important;';

  const exit = button('Leave windowed fullscreen (F or Esc)');
  exit.appendChild(icon(ICON.exit, false));

  bar.append(play, mute, seek, time, exit);
  box.appendChild(bar);

  // Nothing the site has on the document should react to a click on our controls.
  ['pointerdown', 'pointerup', 'pointermove', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'].forEach((t) =>
    bar.addEventListener(t, (e) => e.stopPropagation(), false));
  bar.addEventListener('pointerdown', (e) => e.stopPropagation(), true);

  let dragging = false;
  let raf = 0;
  const duration = () => (isFinite(v.duration) && v.duration > 0 && !isLiveMedia(v) ? v.duration : 0);
  const paint = () => {
    const d = duration();
    const pct = d ? Math.min(100, Math.max(0, (v.currentTime / d) * 100)) : 0;
    fill.style.setProperty('width', pct + '%', 'important');
    thumb.style.setProperty('left', pct + '%', 'important');
    if (d) { seek.style.setProperty('display', 'flex', 'important'); time.textContent = fmt(v.currentTime) + ' / ' + fmt(d); seek.setAttribute('aria-valuenow', String(Math.round(pct))); }
    else { seek.style.setProperty('display', 'none', 'important'); time.textContent = isLiveMedia(v) || v.duration === Infinity ? 'LIVE' : fmt(v.currentTime); }
    playIcon.querySelector('path').setAttribute('d', v.paused ? ICON.play : ICON.pause);
    play.setAttribute('aria-label', v.paused ? 'Play (Space)' : 'Pause (Space)');
    play.title = play.getAttribute('aria-label');
    muteIcon.querySelector('path').setAttribute('d', v.muted || v.volume === 0 ? ICON.mute : ICON.sound);
  };
  const loop = () => { paint(); raf = v.isConnected && !v.paused ? requestAnimationFrame(loop) : 0; };
  const wake = () => { paint(); if (!raf && !v.paused) raf = requestAnimationFrame(loop); };

  const seekTo = (x) => {
    const d = duration();
    if (!d) return;
    const r = seek.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (x - r.left) / Math.max(1, r.width)));
    v.currentTime = ratio * d;
    paint();
  };
  seek.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !duration()) return;
    e.preventDefault();
    dragging = true;
    try { seek.setPointerCapture(e.pointerId); } catch (_) {}
    seekTo(e.clientX);
  });
  seek.addEventListener('pointermove', (e) => { if (dragging) seekTo(e.clientX); });
  const endDrag = (e) => {
    if (!dragging) return;
    dragging = false;
    try { seek.releasePointerCapture(e.pointerId); } catch (_) {}
    log('seek', { t: Math.round(v.currentTime * 100) / 100 });
    paint();
  };
  seek.addEventListener('pointerup', endDrag);
  seek.addEventListener('pointercancel', endDrag);

  play.addEventListener('click', () => {
    if (v.paused) playOrMuted(v);
    else { stopHold(v); nativePause.call(v); }
    paint();
  });
  mute.addEventListener('click', () => {
    v.muted = !v.muted;
    if (!v.muted && v.volume === 0) v.volume = 1;
    paint();
  });
  exit.addEventListener('click', () => { leaveWindowed(); });

  const EVENTS = ['play', 'pause', 'playing', 'timeupdate', 'durationchange', 'loadedmetadata', 'seeked', 'volumechange', 'ratechange', 'emptied'];
  EVENTS.forEach((t) => v.addEventListener(t, wake));
  paint();
  wake();
  log('controls', {});
  return { bar, stop: () => { EVENTS.forEach((t) => v.removeEventListener(t, wake)); if (raf) cancelAnimationFrame(raf); raf = 0; bar.remove(); } };
};
