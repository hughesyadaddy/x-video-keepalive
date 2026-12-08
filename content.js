// X Video Keep Alive Full Screen, by Lokey Labs
//
// Keeps the video you started playing, adds keyboard shortcuts on every video and a built-in windowed
// fullscreen (F) on every site.
// On X: a video YOU started can be paused only by you, or by X scrolling it away.
// X's player otherwise calls video.pause() on its own 0.1-2.7s after play.
// No stack-frame counting; the only stack use is one token check for X's scroll-away
// teardown, and only on the path that would otherwise drop the call.
(() => {
  if (window.__xVideoKeepalive) return;
  window.__xVideoKeepalive = true;

  const nativePause = HTMLMediaElement.prototype.pause;
  const INPUT_BEFORE_PLAY_MS = 1500; // input this long before `play` = you started it
  const USER_PAUSE_MS = 800; // input this long before pause() = you want it paused
  const EXT_WINDOW_MS = 3000; // X's pause burst after the player is resized by entering/leaving windowed
  const EXT_ROLLING_MS = 1500; // ...kept open while that burst keeps arriving
  const MIN_VISIBLE = 0.3; // under this a video is "off screen" for X's pause rule and key targeting
  const KEEP_VISIBLE = 0.8; // a playing video that drops under this (20% off) is paused
  const BOX_ID = 'xvk-windowed';
  const PLAYER = '[data-testid="videoPlayer"]';

  // YouTube never pauses on scroll (Alex, 2026-12-05). Its own player and mini-player handle
  // it: no scroll, carousel or button check pauses anything on any YouTube host or embed.
  const onYouTube = /(^|\.)(youtube\.com|youtube-nocookie\.com|youtu\.be)$/.test(location.hostname);

  // Debug trail, readable as window.__xvkLog in DevTools. Last 300 entries.
  const LOG = (window.__xvkLog = []);
  const log = (e, o) => {
    LOG.push(Object.assign({ t: +(performance.now() / 1000).toFixed(2), e }, o));
    if (LOG.length > 300) LOG.shift();
  };
  const tag = (el) => (el && el.tagName ? el.tagName + (el.title ? '[' + el.title + ']' : '') : String(el));

  // ---- videos inside shadow DOM (Reddit's player, and others) -------------------------
  // document.querySelectorAll cannot see into a shadow root, and `play` does not cross one.
  // Every shadow root created from now on is recorded (this script runs at document_start in
  // the page's own world), gets the play listener, and is searched with the page itself.
  const roots = new Set();
  const playHooks = [];
  const nativeAttach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function () {
    const r = nativeAttach.apply(this, arguments);
    try { roots.add(r); playHooks.forEach((h) => r.addEventListener('play', h, true)); } catch (_) {}
    return r;
  };
  // Shadow roots the server rendered (declarative shadow DOM) never go through attachShadow,
  // so they are found by walking the page for hosts that have an open root.
  const scanRoots = (root) => {
    for (const el of root.querySelectorAll('*')) {
      const r = el.shadowRoot;
      if (!r) continue;
      if (!roots.has(r)) { roots.add(r); try { playHooks.forEach((h) => r.addEventListener('play', h, true)); } catch (_) {} }
      scanRoots(r);
    }
  };
  const allVideos = () => {
    try { scanRoots(document); } catch (_) {}
    const out = [...document.querySelectorAll('video')];
    for (const r of roots) {
      if (!r.host || !r.host.isConnected) { roots.delete(r); continue; }
      out.push(...r.querySelectorAll('video'));
    }
    return out;
  };
  // the parent of a node, stepping out of a shadow root to its host
  const upOne = (n) => n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
  // every shadow host a video sits under, innermost first
  const hostsOf = (v) => { const out = []; for (let n = v.getRootNode(); n instanceof ShadowRoot; n = n.host.getRootNode()) out.push(n.host); return out; };

  // ---- input --------------------------------------------------------------
  let lastInputAt = -1e9; // never: a video that autoplays right after page load is not "yours"
  let lastInputTarget = null;
  let extAt = 0;
  let extLast = 0;
  const fieldLike = (t) =>
    !!t && t.nodeType === 1 && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) ||
      /^(textbox|searchbox|combobox)$/.test(t.getAttribute('role') || ''));
  // Reddit and others put inputs inside shadow roots, where e.target is retargeted to the
  // host. Look at the real target and the deepest focused element too.
  const deepActive = () => { let a = document.activeElement; while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement; return a; };
  const isTextField = (t, e) => fieldLike(t) || fieldLike(deepActive()) ||
    !!(e && e.composedPath && e.composedPath().slice(0, 6).some(fieldLike));
  const onInput = (e) => {
    if (!e.isTrusted) return;
    if (e.type === 'keydown' && (e.metaKey || e.ctrlKey || e.altKey)) return;
    lastInputAt = performance.now();
    lastInputTarget = e.target;
    extAt = 0;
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

  // ---- videos inside iframes (RedGifs and other embeds) --------------------------------
  // This script runs in every frame. Windowed inside an iframe only fills the iframe, so the
  // frame tells its parent, which stretches that iframe over its own viewport (and so on up to
  // the top page). Leaving puts every iframe back exactly as it was.
  const inFrame = window !== window.top;
  const tellParent = (on) => { if (inFrame) try { parent.postMessage({ xvk: 'frame', on }, '*'); } catch (_) {} };
  const grown = new Map(); // iframe element -> its original style attribute
  const iframeOf = (w) => {
    const hits = [...document.querySelectorAll('iframe')];
    for (const r of roots) if (r.host && r.host.isConnected) hits.push(...r.querySelectorAll('iframe'));
    return hits.find((f) => f.contentWindow === w);
  };
  const GROW = [['position', 'fixed'], ['inset', '0'], ['width', '100vw'], ['height', '100vh'], ['max-width', 'none'], ['max-height', 'none'], ['margin', '0'], ['border', '0'], ['z-index', '2147483647'], ['transform', 'none']];
  const shrink = (f) => { if (!grown.has(f)) return; const st = grown.get(f); grown.delete(f); if (st === null) f.removeAttribute('style'); else f.setAttribute('style', st); };
  addEventListener('message', (e) => {
    const d = e.data;
    if (!d || typeof d !== 'object') return;
    if (d.xvk === 'frame') {
      const f = iframeOf(e.source);
      if (!f) return;
      if (d.on) {
        if (!grown.has(f)) grown.set(f, f.getAttribute('style'));
        for (const [k, val] of GROW) f.style.setProperty(k, val, 'important');
        lockScroll();
        document.documentElement.setAttribute('data-xvk-windowed', '');
        tellParent(true);
      } else {
        shrink(f);
        if (!grown.size) { if (!win) document.documentElement.removeAttribute('data-xvk-windowed'); tellParent(false); }
      }
    } else if (d.xvk === 'key' && e.source === window.parent && d.key === 'Escape') {
      if (win) leaveWindowed(); else if (overlay) closeMedia(); else grown.forEach((_, f) => { try { f.contentWindow.postMessage({ xvk: 'key', key: 'Escape' }, '*'); } catch (_) {} });
    } else if (d.xvk === 'key' && e.source === window.parent && (d.key === 'f' || d.key === 'F')) {
      // The page laid its own link over this frame, so no pointer event ever reached us here:
      // fall back to the video that is playing or focused inside the frame.
      const v = windowedVideo() || videoUnderPointer() || targetVideo() || allVideos().find((x) => visibleFraction(x) >= MIN_VISIBLE);
      if (v) { if (isWindowed(v)) leaveWindowed(); else { if (v.paused) v.play().catch(() => {}); enterWindowed(v); } }
    }
  });

  // ---- windowed fullscreen (built in) -------------------------------------
  // The <video> moves into a fixed, full-viewport black box on <body>; a comment node marks
  // its place so leaving puts it back exactly where it was. Moving a video pauses it, so a
  // video that was playing is resumed. Native controls are switched on while windowed.
  let win = null; // { video, box, holder, style, controls, wasPlaying }
  const isWindowed = (v) => !!win && win.video === v;
  const windowedVideo = () => (win && win.video.isConnected ? win.video : undefined);
  const FIT = [
    ['position', 'static'], ['width', '100%'], ['height', '100%'], ['max-width', 'none'], ['max-height', 'none'],
    ['min-width', '0'], ['min-height', '0'], ['margin', '0'], ['top', 'auto'], ['left', 'auto'], ['right', 'auto'], ['bottom', 'auto'],
    ['object-fit', 'contain'], ['background', '#000'], ['display', 'block'],
  ];
  const applyFit = (v) => {
    for (const [k, val] of FIT) {
      if (v.style.getPropertyValue(k) !== val || v.style.getPropertyPriority(k) !== 'important') v.style.setProperty(k, val, 'important');
    }
    unrotate(v);
  };
  // While windowed the page behind must not scroll or show a scrollbar, or the box stops short
  // of the right edge (the old Windowed Fullscreen extension did the same).
  const lockScroll = () => {
    if (document.getElementById('xvk-style')) return;
    const st = document.createElement('style');
    st.id = 'xvk-style';
    // Never `overflow:hidden`: on html/body it resets the scroll position to 0 (X scrolls the page
    // from <body>, and X then lost your place on leaving). Hiding the scrollbar and swallowing
    // wheel/touch scrolling keeps the page exactly where it was.
    st.textContent = 'html[data-xvk-windowed],html[data-xvk-windowed] body{scrollbar-width:none!important;overscroll-behavior:none!important}html[data-xvk-windowed]::-webkit-scrollbar,html[data-xvk-windowed] body::-webkit-scrollbar{display:none!important}';
    (document.head || document.documentElement).appendChild(st);
  };
  // The page behind a windowed video must not move: swallow wheel and touch scrolling outside
  // the video's own controls while windowed.
  const noScroll = (e) => { if (win && e.cancelable) e.preventDefault(); };
  ['wheel', 'touchmove'].forEach((t) => addEventListener(t, noScroll, { capture: true, passive: false }));
  // ---- top layer -----------------------------------------------------------
  // A modal <dialog>, a site popover or anything else the page puts in the top layer paints
  // above every z-index, however large. The top layer is the only place above it, so our box
  // and button join it as manual popovers (no backdrop, no light dismiss), in that order.
  const onTop = new Set();
  const toTop = (el) => {
    if (!el || onTop.has(el) || !el.isConnected) return;
    try { el.setAttribute('popover', 'manual'); el.showPopover(); onTop.add(el); } catch (_) {}
  };
  const offTop = (el) => {
    if (!el || !onTop.has(el)) return;
    onTop.delete(el);
    try { if (el.matches(':popover-open')) el.hidePopover(); } catch (_) {}
  };
  // Locking page scroll and moving the video out of the page can reset the scroll position
  // (X scrolls <body>, not the document). Remember the window, the root, body and every
  // scrolled ancestor of the video on entering, and put them back exactly on leaving.
  const saveScroll = (v) => {
    const list = [[window, scrollX, scrollY]];
    const de = document.documentElement;
    for (const el of [de, document.body]) if (el) list.push([el, el.scrollLeft, el.scrollTop]);
    for (let n = upOne(v); n; n = upOne(n)) if (n.scrollTop || n.scrollLeft) list.push([n, n.scrollLeft, n.scrollTop]);
    return list;
  };
  const restoreScroll = (list) => {
    const put = () => {
      for (const [el, x, y] of list) {
        if (el === window) { if (scrollX !== x || scrollY !== y) scrollTo(x, y); }
        else if (el.isConnected && (el.scrollLeft !== x || el.scrollTop !== y)) { el.scrollLeft = x; el.scrollTop = y; }
      }
    };
    put();
    requestAnimationFrame(() => { put(); setTimeout(put, 120); });
  };
  const enterWindowed = (v) => {
    if (win || !v.parentNode || !document.body) return false;
    lockScroll();
    const box = document.createElement('div');
    box.id = BOX_ID;
    box.style.cssText = 'position:fixed!important;inset:0!important;z-index:2147483647!important;background:#000!important;display:block!important;margin:0!important;padding:0!important;border:0!important;transform:none!important;' +
      // popover UA styles would otherwise shrink it to its content
      'width:100vw!important;height:100vh!important;min-width:0!important;min-height:0!important;max-width:none!important;max-height:none!important;box-sizing:border-box!important;';
    const holder = document.createComment('xvk');
    const scrolls = saveScroll(v);
    v.parentNode.insertBefore(holder, v);
    win = { video: v, box, holder, scrolls, style: v.getAttribute('style'), controls: v.controls, wasPlaying: !v.paused && !v.ended };
    extAt = performance.now();
    settle = { video: v, until: performance.now() + SETTLE_MS };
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
    if (win.wasPlaying) v.play().catch(() => {});
    log('enter', { src: [v.videoWidth, v.videoHeight] });
    tellParent(true);
    return true;
  };
  const leaveWindowed = () => {
    if (!win) return false;
    const { video: v, box, holder, style, controls, wasPlaying, scrolls } = win;
    win = null;
    styleWatch.disconnect();
    boxWatch.disconnect();
    extAt = performance.now();
    settle = { video: v, until: performance.now() + SETTLE_MS };
    flat.delete(v);
    if (v.parentNode === box && holder.parentNode) holder.parentNode.insertBefore(v, holder);
    holder.remove();
    box.remove();
    offTop(btn);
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
  const boxWatch = new MutationObserver(() => { if (win && win.video.parentNode !== win.box) { const { box, holder } = win; win = null; styleWatch.disconnect(); boxWatch.disconnect(); holder.remove(); box.remove(); document.documentElement.removeAttribute('data-xvk-windowed'); tellParent(false); } });
  // X rotates some videos itself with an inline `transform: rotate(+-90deg) scale(1.005)` on
  // the <video> (live streams follow the camera orientation and can change mid-stream).
  // Windowed, that would turn the full-screen box into a cropped strip, so only the turn is
  // dropped while windowed; X's own style is put back on leaving.
  const flat = new WeakMap();
  const unrotate = (v) => {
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
  const styleWatch = new MutationObserver(() => { if (win) applyFit(win.video); });

  // ---- which videos are yours ---------------------------------------------
  const ownedAt = new WeakMap(); // video -> time you started it
  // Entering or leaving windowed makes X re-mount its player: a second <video> appears and
  // starts playing from 0 within a second of your F/Esc. That play is X's, not yours, and must
  // never pause the video you are watching (the old solo rule did, and so did the off-screen
  // check on the original element). `settle` names the video that just moved.
  const SETTLE_MS = 3500;
  let settle = { video: null, until: 0 };
  const settling = (v) => settle.video === v && performance.now() < settle.until;
  const onPlay = (e) => {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement)) return;
      const w = windowedVideo();
      log('play', { windowedExists: !!w, isWindowedOne: w === v, ct: +v.currentTime.toFixed(1) });
      if (settle.video && v !== settle.video && performance.now() < settle.until && settle.video.isConnected) {
        // X's re-mounted copy: silence it, keep the real one going.
        log('interloper', { ct: +v.currentTime.toFixed(1), subject: +settle.video.currentTime.toFixed(1), subjectPaused: settle.video.paused });
        nativePause.call(v);
        if (settle.video.paused && !settle.video.ended) settle.video.play().catch(() => {});
        return;
      }
      const yours = performance.now() - lastInputAt < INPUT_BEFORE_PLAY_MS;
      if (yours) ownedAt.set(v, performance.now());
      // One video at a time: a video that starts playing pauses every other one still
      // playing. On X that matters most (its media viewer keeps a side-panel video and the
      // previous slide going), and the old extension did it on every site.
      // The one exception: a video that started on its own (autoplay) never stops one you
      // started, or the windowed one.
      allVideos().forEach((o) => {
        if (o === v || o.paused || o.ended) return;
        if (!yours && (ownedAt.has(o) || isWindowed(o))) return;
        log('solo', { paused: tag(o), ct: +o.currentTime.toFixed(1), yours });
        nativePause.call(o);
      });
  };
  document.addEventListener('play', onPlay, true);
  playHooks.push(onPlay);

  // ---- one video at a time, and nothing playing off screen -------------------
  // Both rules are enforced on the video elements themselves (plus a slow sweep), not only on
  // the single document listener: a video inside a shadow root, or one the page re-mounts, can
  // otherwise slip past and leave two videos playing or one playing out of sight.
  const watched = new Set(); // every video we have seen, pruned when it leaves the page
  const playedAt = new WeakMap();
  const isPlaying = (v) => !v.paused && !v.ended;
  const known = () => {
    for (const v of watched) if (!v.isConnected) watched.delete(v);
    return [...watched];
  };
  // The keeper is the windowed video, else the one played most recently.
  const keeper = () => {
    const vs = known().filter(isPlaying);
    if (!vs.length) return undefined;
    const w = windowedVideo();
    if (w && vs.includes(w)) return w;
    return vs.reduce((a, b) => ((playedAt.get(b) || 0) >= (playedAt.get(a) || 0) ? b : a));
  };
  const soloSweep = () => {
    if (document.visibilityState !== 'visible') return;
    const k = keeper();
    if (!k) return;
    for (const v of known()) {
      if (v === k || !isPlaying(v) || isWindowed(v)) continue;
      log('solo', { paused: tag(v), ct: +v.currentTime.toFixed(1), how: 'sweep' });
      nativePause.call(v);
    }
  };
  const pauseIfOffscreen = (v, f) => {
    if (onYouTube || document.visibilityState !== 'visible') return;
    if (!isPlaying(v) || isWindowed(v) || settling(v)) return;
    if (f >= KEEP_VISIBLE) return;
    log('offscreen', { visible: +f.toFixed(2), ct: +v.currentTime.toFixed(1), how: 'io' });
    nativePause.call(v);
  };
  const io = 'IntersectionObserver' in window
    ? new IntersectionObserver((entries) => {
        for (const en of entries) {
          const v = en.target;
          if (!isPlaying(v)) continue;
          pauseIfOffscreen(v, Math.min(en.intersectionRatio, visibleFraction(v)));
        }
      }, { threshold: [0, 0.05, 0.2, 0.5, 0.79, 1] })
    : null;
  // Every video the page has: observed for the off-screen rule and watched for `playing`, so a
  // play fires the one-at-a-time rule even when the document listener cannot see it.
  // Cheap by design: the page's own <video> elements plus the shadow roots we already track.
  // Walking the whole document for shadow hosts (allVideos) is only done when the page changes.
  const watchVideos = (deep) => {
    const list = [...document.querySelectorAll('video')];
    for (const r of roots) if (r.host && r.host.isConnected) list.push(...r.querySelectorAll('video'));
    if (deep) { try { scanRoots(document); } catch (_) {} }
    for (const v of list) {
      if (watched.has(v)) continue;
      watched.add(v);
      try { io && io.observe(v); } catch (_) {}
      v.addEventListener('playing', () => {
        // X's re-mounted copy right after F/Esc is never the one you want: it must not become the keeper.
        if (settle.video && v !== settle.video && performance.now() < settle.until && settle.video.isConnected) return;
        playedAt.set(v, performance.now());
        onPlay({ target: v });
      }, true);
    }
  };
  watchVideos(true);
  let lastScan = 0;
  new MutationObserver(() => {
    watchVideos(false);
    if (performance.now() - lastScan < 1500) return;
    lastScan = performance.now();
    watchVideos(true);
  }).observe(document, { childList: true, subtree: true }); // `document`: <html> does not exist yet at document_start
  setInterval(() => watchVideos(false), 1500);
  setInterval(soloSweep, 700);

  // ---- windowed full screen for any media, images and GIFs included ----------
  // F on an image (a GIF is an image), a picture element or a canvas fills the window the same
  // way a video does. The original stays untouched in the page; a copy is shown, so nothing
  // re-lays-out and leaving puts the page back exactly where it was.
  let overlay = null; // { el, box, scrolls }
  // Only real pictures: big on screen and in pixels, not a round or square avatar, not an icon,
  // emoji, logo or sprite. Anything small stays untouched so F never hijacks a profile picture.
  const MIN_W = 240, MIN_H = 160, MIN_NATURAL = 300;
  const expandable = (el) => {
    if (!el || !el.isConnected || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    if (r.width < MIN_W || r.height < MIN_H) return false;
    const ratio = r.width / r.height;
    if (ratio > 6 || ratio < 1 / 6) return false; // banners, dividers, sprite strips
    const img = el.tagName === 'IMG' ? el : el.tagName === 'PICTURE' ? el.querySelector('img') : null;
    if (el.tagName === 'CANVAS') return true;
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
  // The iframe under the pointer, whether or not something is laid over it.
  const frameUnderPointer = () => {
    if (mx < 0) return undefined;
    const stack = document.elementsFromPoint(mx, my);
    for (const el of stack) if (el.tagName === 'IFRAME') return el;
    const frames = [document, ...[...roots].filter((r) => r.host && r.host.isConnected)];
    let best, area = 0;
    for (const root of frames) {
      for (const f of root.querySelectorAll('iframe')) {
        const r = f.getBoundingClientRect();
        if (r.width < 120 || r.height < 90) continue;
        if (mx < r.left || mx > r.right || my < r.top || my > r.bottom) continue;
        if (r.width * r.height <= area) continue;
        best = f; area = r.width * r.height;
      }
    }
    return best;
  };
  const mediaUnderPointer = () => {
    if (mx < 0) return undefined;
    const stack = document.elementsFromPoint(mx, my);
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
        if (mx < r.left || mx > r.right || my < r.top || my > r.bottom) continue;
        if (r.width * r.height <= area || !expandable(m)) continue;
        best = m; area = r.width * r.height;
      }
    }
    return best;
  };
  const openMedia = (el) => {
    if (win || overlay || !el || !document.documentElement) return false;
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
      if (el.currentSrc) node.src = el.currentSrc;
    }
    node.style.cssText = 'display:block!important;margin:0!important;max-width:none!important;max-height:none!important;width:100vw!important;height:100vh!important;object-fit:contain!important;position:static!important;transform:none!important;inset:auto!important;';
    box.appendChild(node);
    overlay = { el, box, scrolls: saveScroll(el) };
    lockScroll();
    document.documentElement.setAttribute('data-xvk-windowed', 'media');
    document.documentElement.appendChild(box);
    toTop(box);
    log('media-enter', { tag: tag(el) });
    return true;
  };
  const closeMedia = () => {
    if (!overlay) return false;
    const { box, scrolls } = overlay;
    overlay = null;
    offTop(box);
    box.remove();
    if (!win) document.documentElement.removeAttribute('data-xvk-windowed');
    restoreScroll(scrolls);
    log('media-leave', {});
    return true;
  };
  // Anything the page puts in the top layer after our box paints over it (Reddit's header and
  // menus do). Whenever a new top-layer element appears, our box is shown again, which moves it
  // back to the very top without touching the video inside.
  const seenTop = new WeakSet();
  setInterval(() => {
    const b = (win && win.box) || (overlay && overlay.box);
    if (!b || !b.isConnected) return;
    let fresh = false;
    try {
      if (!b.matches(':popover-open')) { toTop(b); fresh = true; }
      const others = [...document.querySelectorAll(':popover-open, dialog:modal')].filter((e) => e !== b && !b.contains(e) && e !== btn);
      for (const o of others) if (!seenTop.has(o)) { seenTop.add(o); fresh = true; }
      if (fresh) {
        offTop(b);
        toTop(b);
        if (btn && btn.isConnected && btn.matches(':popover-open')) { offTop(btn); toTop(btn); }
      }
    } catch (_) {}
  }, 300);

  // How much of the video can actually be seen: clipped by the viewport and by every
  // ancestor that clips overflow. X's media viewer slides its videos sideways inside a
  // clipped box (no scroll event, no vertical movement), so one axis is not enough.
  const visibleFraction = (v) => {
    const r = v.getBoundingClientRect();
    const area = r.width * r.height;
    if (!area) return 0;
    let l = Math.max(r.left, 0), t = Math.max(r.top, 0), rt = Math.min(r.right, innerWidth), b = Math.min(r.bottom, innerHeight);
    for (let e = upOne(v); e && e !== document.body; e = upOne(e)) {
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
  // Any pointer event gives the position (a page that loads, or a tab you come back to, with the
  // pointer already resting on a video sends mouseover/pointerover but no movement).
  const track = (e) => { if (e.isTrusted && e.clientX >= 0) { mx = e.clientX; my = e.clientY; } };
  ['mousemove', 'pointermove', 'mouseover', 'pointerover', 'mousedown', 'pointerdown', 'mouseup', 'wheel', 'dragover'].forEach((t) =>
    addEventListener(t, track, { capture: true, passive: true }));
  // Pointer left the page (out through an edge): it is over no video. A mouseout with no
  // target into another element (shadow roots, iframes) does not count unless it is at the edge.
  addEventListener('mouseout', (e) => {
    if (!e.isTrusted || e.relatedTarget) return;
    if (e.clientX <= 0 || e.clientY <= 0 || e.clientX >= innerWidth - 1 || e.clientY >= innerHeight - 1) { mx = -1; my = -1; }
  }, { capture: true, passive: true });
  document.addEventListener('mouseleave', () => { mx = -1; my = -1; }, { passive: true });
  const playerOf = (v) => v.closest(PLAYER) || v;
  const boxOf = (v) => playerOf(v).getBoundingClientRect();
  // is el (from a hit test or a click, so retargeted to the page) part of v's player?
  const within = (v, el) => v === el || playerOf(v).contains(el) || hostsOf(v).includes(el);
  const videoUnderPointer = () => {
    if (mx < 0) return undefined;
    const vs = allVideos();
    // Hit-test first, so a video in a layer on top (X's media viewer) beats one behind it.
    for (const el of document.elementsFromPoint(mx, my)) {
      const v = vs.find((v) => within(v, el));
      if (v) return v;
    }
    // A dialog or modal on top (login, menus) that does not hold the video: the pointer is on it, not the video.
    const top = document.elementsFromPoint(mx, my)[0];
    const modal = top && top.closest && top.closest('dialog, [role="dialog"], [aria-modal="true"]');
    if (modal && !vs.some((v) => modal.contains(v) || within(v, modal))) return undefined;
    return vs.find((v) => {
      const r = boxOf(v);
      return r.width > 0 && mx >= r.left && mx <= r.right && my >= r.top && my <= r.bottom;
    });
  };

  // Which video a key press is about: the windowed one, else the one under the pointer,
  // else the one whose player has focus, else a playing one on screen.
  const targetVideo = () => {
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

  // ---- expand button -------------------------------------------------------
  // A small button in the top-right corner of the video under the pointer (and of the screen
  // while windowed). Click it to enter or leave windowed fullscreen, same as F.
  const NS = 'http://www.w3.org/2000/svg';
  // Settings from bridge.js (same ones the old Windowed Fullscreen extension had): on/off per
  // site, and the button's corner, size and margins.
  const cfg = { e: true, p: 0, s: 32, h: 10, v: 10 };
  document.addEventListener('xvk-config', (e) => { try { Object.assign(cfg, JSON.parse(e.detail)); } catch (_) {} });
  document.dispatchEvent(new Event('xvk-hello'));
  let btn = null;
  const makeBtn = () => {
    const b = document.createElement('div');
    b.id = 'xvk-btn';
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '-1');
    b.style.cssText = 'box-sizing:border-box!important;position:fixed!important;z-index:2147483647!important;width:' + cfg.s + 'px!important;height:' + cfg.s + 'px!important;border-radius:8px!important;background:rgba(20,24,28,.78)!important;color:#fff!important;display:none!important;align-items:center!important;justify-content:center!important;cursor:pointer!important;box-shadow:0 1px 6px rgba(0,0,0,.5)!important;margin:0!important;padding:0!important;border:1px solid rgba(255,255,255,.25)!important;transition:background .12s;';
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
      if (win) leaveWindowed();
      else { const v = btnVideo; if (v && v.isConnected) { if (v.paused) v.play().catch(() => {}); enterWindowed(v); } }
      hideBtn();
      updateBtn();
    }, true);
    return b;
  };
  let btnVideo = null;
  let btnRaf = 0;
  const EXPAND = 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5';
  const SHRINK = 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5';
  const hideBtn = () => { if (btn) btn.style.setProperty('display', 'none', 'important'); btnVideo = null; };
  const updateBtn = () => {
    btnRaf = 0;
    if (!document.documentElement || document.fullscreenElement || !cfg.e) return hideBtn();
    const v = windowedVideo() || videoUnderPointer();
    const r = v && (isWindowed(v) ? { top: 0, right: innerWidth, left: 0, width: innerWidth, height: innerHeight } : boxOf(v));
    if (!v || r.width < 200 || r.height < 110 || r.bottom < 0 || r.top > innerHeight) return hideBtn();
    if (!btn) btn = makeBtn();
    const home = (win && win.box.parentNode) || document.documentElement;
    if (!btn.isConnected || (win && btn.parentNode !== home)) { offTop(btn); home.appendChild(btn); }
    else if (win && home.lastChild !== btn) { offTop(btn); home.appendChild(btn); }
    btnVideo = v;
    btn._path.setAttribute('d', isWindowed(v) ? SHRINK : EXPAND);
    btn.setAttribute('aria-label', isWindowed(v) ? 'Leave windowed fullscreen' : 'Windowed fullscreen');
    btn.title = isWindowed(v) ? 'Leave windowed fullscreen (F or Esc)' : 'Windowed fullscreen (F)';
    // Corner, size and margins as in the old extension: 0 top right, 1 top left, 2 bottom right,
    // 3 bottom left, 4 top center, 5 bottom center, 6 right middle, 7 left middle.
    const z = cfg.s, H = cfg.h, V = cfg.v;
    const L = Math.max(r.left, 0), R = Math.min(r.right, innerWidth), T = Math.max(r.top, 0), B = Math.min(r.bottom, innerHeight);
    const cx = (L + R) / 2 - z / 2 + H, cy = (T + B) / 2 - z / 2 - V;
    const at = [[T + V, R - H - z], [T + V, L + H], [B - V - z, R - H - z], [B - V - z, L + H], [T + V, cx], [B - V - z, cx], [cy, R - H - z], [cy, L + H]][cfg.p] || [T + V, R - H - z];
    btn.style.setProperty('width', z + 'px', 'important');
    btn.style.setProperty('height', z + 'px', 'important');
    btn.style.setProperty('top', at[0] + 'px', 'important');
    btn.style.setProperty('left', at[1] + 'px', 'important');
    btn.style.setProperty('display', 'flex', 'important');
    // Above the windowed box (and above any top-layer UI the page opened) while windowed.
    if (isWindowed(v)) toTop(btn); else offTop(btn);
  };
  const queueBtn = () => { if (!btnRaf) btnRaf = requestAnimationFrame(updateBtn); };
  ['mousemove', 'pointermove', 'mouseover', 'scroll', 'resize'].forEach((t) => addEventListener(t, queueBtn, { capture: true, passive: true }));
  addEventListener('mouseout', (e) => { if (!e.relatedTarget && (mx < 0)) hideBtn(); }, { capture: true, passive: true });
  setInterval(() => { if (btn && btn.style.display !== 'none') queueBtn(); }, 500);

  // Keyboard shortcuts on every video. Ours run first and X's player never sees them.
  addEventListener(
    'keydown',
    (e) => {
      if (!e.isTrusted || e.metaKey || e.ctrlKey || e.altKey || isTextField(e.target, e)) return;
      if (document.fullscreenElement) return; // X's native fullscreen: leave the browser's keys alone
      const key = e.key;
      // F is about the video under the cursor and nothing else (or the windowed one, to
      // leave); every other key falls back to the focused or playing video.
      const isF = key === 'f' || key === 'F';
      if (key === 'Escape' && overlay) { // an expanded image or GIF: Esc leaves, nothing else sees it
        closeMedia();
        e.preventDefault();
        e.stopImmediatePropagation();
        claimed.add(key);
        return;
      }
      const v = isF ? windowedVideo() || (cfg.e ? videoUnderPointer() : undefined) : targetVideo();
      // No video under the pointer: F expands the image or GIF that is.
      if (isF && !v && !win) {
        const done = overlay ? closeMedia() : cfg.e && openMedia(mediaUnderPointer());
        if (done) {
          log('key', { key, target: 'media', handled: true });
          e.preventDefault();
          e.stopImmediatePropagation();
          claimed.add(key);
          return;
        }
      }
      let handled = false;
      if (key === 'Escape' && grown.size) {
        // an iframe of ours is expanded and keyboard focus is out here: tell it to leave
        grown.forEach((_, f) => { try { f.contentWindow.postMessage({ xvk: 'key', key }, '*'); handled = true; } catch (_) {} });
      }
      if (!v && cfg.e && isF && mx >= 0) {
        // F with the pointer over an iframe that does not have keyboard focus (a RedGifs embed in a
        // Reddit post): hand the key to that frame. Feeds lay their own link over the embed, so the
        // iframe is usually not the top element; the biggest frame box holding the pointer wins.
        const f = frameUnderPointer();
        if (f && f.contentWindow) { try { f.contentWindow.postMessage({ xvk: 'key', key }, '*'); handled = true; } catch (_) {} }
      }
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
            handled = win ? leaveWindowed() : enterWindowed(v);
            break;
          case 'Escape': handled = win ? leaveWindowed() : closeMedia(); break;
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
      const v = e.composedPath ? e.composedPath()[0] : e.target; // through shadow roots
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
    if (onYouTube || document.visibilityState !== 'visible') return;
    allVideos().forEach((v) => {
      if (v.paused || v.ended || isWindowed(v)) return;
      if (settling(v)) { scheduleOffscreenCheck(settle.until - performance.now() + 100); return; } // X is still re-rendering after F/Esc
      const f = visibleFraction(v);
      if (f < KEEP_VISIBLE) {
        log('offscreen', { visible: +f.toFixed(2), ct: +v.currentTime.toFixed(1) });
        nativePause.call(v);
      }
    });
  };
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
      const hit = allVideos().some((v) => within(v, e.target));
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
          win || ext || settling(this) || (started !== undefined && !userWantsPause && visibleFraction(this) >= MIN_VISIBLE);
        const tear = drop && !win && !settling(this) && (new Error().stack || '').includes('teardown');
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
