// X Video Keepalive
//
// One rule: a video YOU started can be paused only by you, or by X scrolling it away.
// X's player otherwise calls video.pause() on its own 0.1–2.7s after play, and every
// ~0.3s for as long as the "Windowed Fullscreen for Videos" extension holds the video.
// No stack-frame counting; the only stack use is one token check for X's scroll-away
// teardown, and only on the path that would otherwise drop the call.
(() => {
  if (window.__xVideoKeepalive) return;
  window.__xVideoKeepalive = true;

  const nativePause = HTMLMediaElement.prototype.pause;
  const INPUT_BEFORE_PLAY_MS = 1500; // input this long before `play` = you started it
  const USER_PAUSE_MS = 800; // input this long before pause() = you want it paused
  const EXT_WINDOW_MS = 3000; // X's pause burst after the wffv button resizes the player
  const EXT_ROLLING_MS = 1500; // ...kept open while that burst keeps arriving
  const MIN_VISIBLE = 0.3; // under this a video is "off screen" for X's pause rule and key targeting
  const KEEP_VISIBLE = 0.8; // a playing video that drops under this (20% off) is paused
  const WFFV = '[class*="wffv-"]';
  const WFFV_BUTTON = '.wffv-windowedFullscreenButton';
  const PLAYER = '[data-testid="videoPlayer"]';

  // Debug trail, readable as window.__xvkLog in DevTools. Last 300 entries.
  const LOG = (window.__xvkLog = []);
  const log = (e, o) => {
    LOG.push(Object.assign({ t: +(performance.now() / 1000).toFixed(2), e }, o));
    if (LOG.length > 300) LOG.shift();
  };
  const tag = (el) => (el && el.tagName ? el.tagName + (el.title ? '[' + el.title + ']' : '') : String(el));

  // ---- input --------------------------------------------------------------
  let lastInputAt = 0;
  let lastInputTarget = null;
  let extAt = 0;
  let extLast = 0;
  const isTextField = (t) =>
    !!t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const onInput = (e) => {
    if (!e.isTrusted) return;
    if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return;
    if (e.target && e.target.closest && e.target.closest(WFFV)) {
      extAt = performance.now(); // resizing the player is not a pause request
    } else {
      lastInputAt = performance.now();
      lastInputTarget = e.target;
      extAt = 0;
    }
  };
  ['pointerdown', 'pointerup', 'keydown'].forEach((t) => addEventListener(t, onInput, true));
  // Clicking a video's native controls moves keyboard focus into them, and Chrome then
  // consumes keys (Escape/Space/F...) before the page sees them. Never let a video keep focus;
  // our key handler covers everything those controls would have done.
  // (A periodic check rather than a focus event: Chrome does not reliably surface focus
  // changes that happen inside its own control shadow tree.)
  setInterval(() => {
    const a = document.activeElement;
    if (a instanceof HTMLVideoElement) {
      log('blur', { from: tag(a) });
      a.blur();
    }
  }, 250);
  const extActive = (now) =>
    extAt !== 0 && (now - extAt < EXT_WINDOW_MS || now - extLast < EXT_ROLLING_MS);

  // ---- windowed fullscreen (third-party "Windowed Fullscreen for Videos") ---
  // Measured: that extension moves the <video> into `body > div[position:fixed]` next to
  // its "Leave windowed fullscreen" button, and gives it native controls. Each timeline
  // video has an invisible "Enter windowed fullscreen" button inside its top-right corner.
  const leaveButtonOf = (v) => {
    const p = v.parentElement;
    return p && getComputedStyle(p).position === 'fixed' ? p.querySelector(WFFV_BUTTON) : null;
  };
  const isWindowed = (v) => !!leaveButtonOf(v);
  const windowedVideo = () => [...document.querySelectorAll('video')].find(isWindowed);
  const enterButtonOf = (v) => {
    // That extension keeps the button-to-video link in a closure, but it marks a video's
    // button with `data-wffv-mouse-move` whenever the mouse moves over that video's
    // container. A synthetic mousemove on the video lights up exactly its button.
    const all = [...document.querySelectorAll(WFFV_BUTTON)].filter(
      (b) => !(b.parentElement && getComputedStyle(b.parentElement).position === 'fixed' && b.parentElement.querySelector('video'))
    );
    all.forEach((b) => b.removeAttribute('data-wffv-mouse-move'));
    v.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    const marked = all.find((b) => b.hasAttribute('data-wffv-mouse-move'));
    if (marked) return marked;
    // Fallback by geometry. The extension only re-places its buttons on scroll; a player
    // that moved or resized since load (xhamster's does) leaves the button outside the
    // video's box. Ask it to re-place them first, then take the button inside the box,
    // else the one nearest the video's top-right corner (its default spot).
    document.dispatchEvent(new Event('scroll'));
    const r = v.getBoundingClientRect();
    const buttons = all.filter((b) => b.getBoundingClientRect().width > 0);
    const inside = buttons.find((b) => {
      const q = b.getBoundingClientRect();
      return q.left >= r.left && q.right <= r.right && q.top >= r.top && q.bottom <= r.bottom;
    });
    if (inside) return inside;
    let best = null;
    let bestD = 80; // px; farther than this is some other video's button
    for (const b of buttons) {
      const q = b.getBoundingClientRect();
      const d = Math.hypot(q.right - r.right, q.top - r.top);
      if (d < bestD) { bestD = d; best = b; }
    }
    return best;
  };
  // Debug snapshot of a windowed video's layout (readable in __xvkLog after F).
  const geometry = (v) => {
    const rect = (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); };
    const cs = getComputedStyle(v);
    const c = v.parentElement;
    const odd = [];
    for (let e = c; e && e !== document.documentElement; e = e.parentElement) {
      const s = getComputedStyle(e);
      if (s.transform !== 'none' || s.zoom !== '1' || s.contain !== 'none' || s.filter !== 'none' || s.perspective !== 'none') odd.push(tag(e) + ' ' + rect(e) + ' t=' + s.transform + ' z=' + s.zoom + ' c=' + s.contain);
    }
    // Column brightness of the actual frame (0-255, 16 bands left to right): a black band
    // or a thin line that is part of the picture shows up here.
    let frame = 'n/a';
    try {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 36;
      cv.getContext('2d').drawImage(v, 0, 0, 64, 36);
      const d = cv.getContext('2d').getImageData(0, 0, 64, 36).data;
      frame = [];
      for (let b = 0; b < 16; b++) { let sum = 0; for (let x = b * 4; x < b * 4 + 4; x++) for (let y = 0; y < 36; y++) { const i = (y * 64 + x) * 4; sum += d[i] + d[i + 1] + d[i + 2]; } frame.push(Math.round(sum / (4 * 36 * 3))); }
    } catch (e) { frame = 'err ' + e.message; }
    const at = (x, y) => document.elementsFromPoint(x, y).slice(0, 4).map((e) => tag(e) + (e.id ? '#' + e.id : '') + ' ' + rect(e));
    return {
      vp: [innerWidth, innerHeight], video: rect(v), src: [v.videoWidth, v.videoHeight], frame,
      atRight: at(innerWidth * 0.85, innerHeight / 2), atMid: at(innerWidth * 0.6, innerHeight / 2), w: cs.width, h: cs.height, pos: cs.position, tf: cs.transform, fit: cs.objectFit, inline: v.getAttribute('style'),
      container: c && c.id, crect: c && rect(c), videosInContainer: c ? c.querySelectorAll('video').length : -1, odd, windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen'),
    };
  };
  // X rotates some videos itself with an inline `transform: rotate(±90deg) scale(1.005)` on
  // the <video> (live streams: it follows the camera orientation and can change mid-stream).
  // Windowed, that turns the full-screen box into a cropped strip with Chrome's control bar on
  // its side. While a video is windowed its transform is dropped, so the browser shows it the
  // default way with the normal bar at the bottom; X's value comes back on leaving. Inline
  // !important beats the other extension's stylesheet !important, so this needs no new UI.
  const flat = new WeakMap(); // video -> X's own inline transform (value, priority)
  const unrotate = (v) => {
    if (!isWindowed(v)) return;
    const val = v.style.getPropertyValue('transform');
    if (v.style.getPropertyPriority('transform') === 'important') return; // already ours
    const m = /rotate\((-?\d+)deg\)/.exec(val);
    if (!m || Number(m[1]) % 360 === 0) return; // not inverted: leave it alone
    flat.set(v, [val, '']);
    v.style.setProperty('transform', val.replace(m[0], 'rotate(0deg)'), 'important'); // only the turn goes
    log('unrotate', { was: val });
  };
  const rerotate = (v) => {
    const saved = flat.get(v);
    if (!saved) return;
    flat.delete(v);
    if (saved[0]) v.style.setProperty('transform', saved[0], saved[1]); else v.style.removeProperty('transform');
  };
  // X rewrites the inline style whenever it re-renders (and when a stream's orientation
  // changes), dropping our value: watch the windowed video's style and strip again.
  const styleWatch = new MutationObserver((ms) => ms.forEach((m) => { if (m.target.style.getPropertyPriority('transform') !== 'important') { flat.delete(m.target); unrotate(m.target); } }));
  const watchStyle = (v) => styleWatch.observe(v, { attributes: true, attributeFilter: ['style'] });
  // Entering and leaving are both taken from that extension's own <html> attribute, in the same
  // task it sets it, before anything is painted: no frame with the turned video. Leaving by any
  // route (our keys, its button) hands the video back to X with its own transform.
  new MutationObserver(() => {
    if (document.documentElement.hasAttribute('data-wffv-windowed-fullscreen')) {
      const v = windowedVideo();
      if (v) { watchStyle(v); unrotate(v); }
    } else document.querySelectorAll('video').forEach(rerotate);
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['data-wffv-windowed-fullscreen'] });
  const press = (b) => {
    log('press', { button: tag(b) });
    if (!b) return false;
    extAt = performance.now();
    b.click();
    return true;
  };

  // ---- which videos are yours ---------------------------------------------
  const ownedAt = new WeakMap(); // video -> time you started it
  document.addEventListener(
    'play',
    (e) => {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement)) return;
      const w = windowedVideo();
      log('play', { windowedExists: !!w, isWindowedOne: w === v, ct: +v.currentTime.toFixed(1) });
      const yours = performance.now() - lastInputAt < INPUT_BEFORE_PLAY_MS;
      if (yours) ownedAt.set(v, performance.now());
      // One video at a time: a video that starts playing pauses every other one still
      // playing (X's media viewer keeps a side-panel video and the previous slide going).
      // The one exception: a video that started on its own (autoplay) never stops one you
      // started, or the windowed one.
      document.querySelectorAll('video').forEach((o) => {
        if (o === v || o.paused || o.ended) return;
        if (!yours && (ownedAt.has(o) || isWindowed(o))) return;
        log('solo', { paused: tag(o), ct: +o.currentTime.toFixed(1), yours });
        nativePause.call(o);
      });
    },
    true
  );

  // How much of the video can actually be seen: clipped by the viewport and by every
  // ancestor that clips overflow. X's media viewer slides its videos sideways inside a
  // clipped box (no scroll event, no vertical movement), so one axis is not enough.
  const visibleFraction = (v) => {
    const r = v.getBoundingClientRect();
    const area = r.width * r.height;
    if (!area) return 0;
    let l = Math.max(r.left, 0), t = Math.max(r.top, 0), rt = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
    for (let e = v.parentElement; e && e !== document.body; e = e.parentElement) {
      const cs = getComputedStyle(e);
      if (cs.overflowX === 'visible' && cs.overflowY === 'visible') continue;
      const q = e.getBoundingClientRect();
      l = Math.max(l, q.left); t = Math.max(t, q.top); rt = Math.min(rt, q.right); b = Math.min(b, q.bottom);
    }
    return (Math.max(0, rt - l) * Math.max(0, b - t)) / area;
  };
  // Your pause click must land on this video's player; a click on Like or the
  // scrollbar right after play is not a pause request.
  const inputWasOnPlayer = (v) => {
    const player = v.closest(PLAYER);
    return !player || (lastInputTarget && player.contains(lastInputTarget));
  };

  // ---- keys ---------------------------------------------------------------
  // X stacks overlays on its videos, so the pointer never "hovers" the <video> itself;
  // track the pointer and pick the video whose box contains it when F is pressed.
  let mx = -1;
  let my = -1;
  addEventListener('mousemove', (e) => { if (e.isTrusted) { mx = e.clientX; my = e.clientY; } }, { capture: true, passive: true });
  const playerOf = (v) => v.closest(PLAYER) || v;
  const boxOf = (v) => playerOf(v).getBoundingClientRect();
  const videoUnderPointer = () => {
    if (mx < 0) return undefined;
    const vs = [...document.querySelectorAll('video')];
    // Hit-test first, so a video in a layer on top (X's media viewer) beats one behind it.
    for (const el of document.elementsFromPoint(mx, my)) {
      const v = vs.find((v) => v === el || playerOf(v).contains(el));
      if (v) return v;
    }
    return vs.find((v) => {
      const r = boxOf(v);
      return r.width > 0 && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
    });
  };

  // Which video a key press is about: the windowed one, else the one under the pointer,
  // else the one whose player has focus, else a playing one on screen.
  const targetVideo = () => {
    const vs = [...document.querySelectorAll('video')];
    const a = document.activeElement;
    return (
      windowedVideo() ||
      videoUnderPointer() ||
      vs.find((v) => a && (v.closest(PLAYER) || v).contains(a)) ||
      // Players that focus a wrapper around the <video> (xhamster's does): the
      // focused element is an ancestor of the video, not inside it.
      vs.find((v) => a && a !== document.body && a !== document.documentElement && a.contains(v)) ||
      vs.find((v) => !v.paused && visibleFraction(v) >= MIN_VISIBLE)
    );
  };

  // YouTube-style keys. Ours run first and X's player never sees them.
  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || e.metaKey || e.ctrlKey || e.altKey || isTextField(e.target)) return;
      if (document.fullscreenElement) return; // X's native fullscreen: leave the browser's keys alone
      const key = e.key;
      // F is about the video under the cursor and nothing else (or the windowed one, to
      // leave); every other key falls back to the focused or playing video.
      const v = key === 'f' || key === 'F' ? windowedVideo() || videoUnderPointer() : targetVideo();
      let handled = false;
      if (v) {
        const win = isWindowed(v);
        const seek = (d) => { v.currentTime = Math.min(v.duration || Infinity, Math.max(0, v.currentTime + d)); };
        const vol = (d) => { v.volume = Math.min(1, Math.max(0, v.volume + d)); v.muted = v.volume === 0; };
        const rate = (d) => { v.playbackRate = Math.min(2, Math.max(0.25, Math.round((v.playbackRate + d) * 4) / 4)); };
        handled = true;
        switch (key) {
          case 'f': case 'F':
            // Start an unplayed video before expanding: some players (sotwe) re-render on a
            // surface click and yank the <video> back out of the windowed overlay.
            if (!win) {
              v.muted = false; // X autoplays muted; expanding it means you want to hear it
              if (v.volume === 0) v.volume = 1;
              if (v.paused) v.play().catch(() => {});
            }
            handled = press(win ? leaveButtonOf(v) : enterButtonOf(v));
            if (!win) { unrotate(v); setTimeout(() => log('geo', geometry(v)), 300); }
            break;
          case 'Escape': handled = win && press(leaveButtonOf(v)); break;
          case ' ': case 'k': case 'K': if (v.paused) v.play().catch(() => {}); else nativePause.call(v); break;
          case 'j': case 'J': seek(-10); break;
          case 'l': case 'L': seek(10); break;
          case 'ArrowLeft': seek(-5); break;
          case 'ArrowRight': seek(5); break;
          case 'Home': v.currentTime = 0; break;
          case 'End': if (isFinite(v.duration)) v.currentTime = v.duration; break;
          case 'ArrowUp': vol(0.05); break;
          case 'ArrowDown': vol(-0.05); break;
          case 'm': case 'M': v.muted = !v.muted; break;
          case '<': rate(-0.25); break;
          case '>': rate(0.25); break;
          case ',': if (v.paused) seek(-1 / 30); break;
          case '.': if (v.paused) seek(1 / 30); break;
          default:
            if (/^[0-9]$/.test(key) && isFinite(v.duration)) v.currentTime = (Number(key) / 10) * v.duration;
            else handled = false;
        }
      }
      log('key', { key, target: tag(e.target), active: tag(document.activeElement), pageFocused: document.hasFocus(), hasVideo: !!v, handled });
      if (handled) {
        e.preventDefault();
        e.stopImmediatePropagation();
        claimed.add(key);
      } else {
        scheduleOffscreenCheck();
      }
    },
    true
  );
  // Some players act on keypress/keyup instead of keydown; swallow those too for keys we took.
  const claimed = new Set();
  ['keypress', 'keyup'].forEach((t) =>
    addEventListener(
      t,
      (e) => {
        if (!claimed.has(e.key)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (t === 'keyup') claimed.delete(e.key);
      },
      true
    )
  );

  // Click on the picture toggles play/pause. Chrome's native player only starts from its
  // control bar; sites add click-to-play themselves and some (sotwe) re-render on the click,
  // which pulls a windowed <video> out of the overlay. A windowed video's click is claimed
  // here before the site sees it; an in-page click toggles only if nothing else reacted.
  const togglePlay = (v) => {
    if (v.paused) v.play().catch(() => {});
    else nativePause.call(v);
  };
  addEventListener(
    'click',
    (e) => {
      const v = e.target;
      if (!e.isTrusted || !(v instanceof HTMLVideoElement) || !v.controls) return;
      const r = v.getBoundingClientRect();
      if (e.clientY > r.bottom - 48) return; // native control bar
      const wasPaused = v.paused;
      if (isWindowed(v)) e.stopImmediatePropagation();
      setTimeout(() => {
        if (v.isConnected && v.paused === wasPaused) togglePlay(v);
      }, 150);
    },
    true
  );

  // A playing video that goes more than 20% off screen is paused, on every site. Only
  // your own scrolling, a click away from any video (a carousel's arrows) or a key we did
  // not take can trigger this; never a tab switch, window blur or resize, so background
  // playback is untouched.
  let offscreenCheck = 0;
  const pauseOffscreen = () => {
    offscreenCheck = 0;
    if (document.visibilityState !== 'visible') return;
    document.querySelectorAll('video').forEach((v) => {
      if (v.paused || v.ended || isWindowed(v)) return;
      const f = visibleFraction(v);
      if (f < KEEP_VISIBLE) {
        log('offscreen', { visible: +f.toFixed(2), ct: +v.currentTime.toFixed(1) });
        nativePause.call(v);
      }
    });
  };
  // YouTube: never pause on scroll (Alex, 2026-12-05). Its own player and mini-player handle it.
  const onYouTube = /(^|\.)youtube(-nocookie)?\.com$/.test(location.hostname);
  const scheduleOffscreenCheck = (ms) => {
    if (onYouTube) return;
    if (!offscreenCheck) offscreenCheck = setTimeout(pauseOffscreen, ms || 150);
  };
  addEventListener('scroll', () => scheduleOffscreenCheck(150), { capture: true, passive: true });
  // Carousels (X's media viewer) move videos with a transform, not a scroll. A click that
  // lands outside every video (its arrows) is followed by a check once the slide settles.
  addEventListener(
    'pointerup',
    (e) => {
      if (!e.isTrusted) return;
      const vs = [...document.querySelectorAll('video')];
      const hit = vs.some((v) => v === e.target || playerOf(v).contains(e.target));
      if (!hit) scheduleOffscreenCheck(700);
    },
    true
  );

  // ---- the guard (x.com / twitter.com only; measured against X's player) ----
  const onX = /(^|\.)(x|twitter)\.com$/.test(location.hostname);
  if (onX) HTMLMediaElement.prototype.pause = function () {
    try {
      if (this instanceof HTMLVideoElement && !this.ended && this.isConnected) {
        const now = performance.now();
        const started = ownedAt.get(this);
        const userWantsPause =
          started !== undefined &&
          lastInputAt > started &&
          now - lastInputAt < USER_PAUSE_MS &&
          inputWasOnPlayer(this);
        const win = isWindowed(this);
        const ext = extActive(now);
        const drop =
          win || ext || (started !== undefined && !userWantsPause && visibleFraction(this) >= MIN_VISIBLE);
        const tear = drop && (new Error().stack || '').includes('teardown');
        log('pause', { ct: +this.currentTime.toFixed(1), drop: drop && !tear, win, ext, owned: started !== undefined, user: userWantsPause, tear });
        if (drop && !tear) {
          if (ext) extLast = now;
          return;
        }
      }
    } catch (_) {}
    return nativePause.apply(this, arguments);
  };
})();
