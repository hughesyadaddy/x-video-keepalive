// X Video Keep Alive Full Screen settings bridge (isolated world). The main script cannot reach chrome.storage,
// so this reads the settings and hands them over as a page event. Same settings as the old
// "Windowed Fullscreen for Videos": on/off per site, button corner, size and margins.
(() => {
  const DEFAULTS = { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
  let cfg = null;
  let dead = false;
  // After the extension is reloaded or updated, scripts already injected into open tabs are orphaned:
  // every chrome.* call throws "Extension context invalidated". Detect that and go quiet.
  const alive = () => {
    if (dead) return false;
    try { if (chrome.runtime && chrome.runtime.id) return true; } catch (e) {}
    shutdown();
    return false;
  };
  const resolve = (data) => {
    const d = (data && data.defaultSettings) || DEFAULTS;
    const urls = (data && data.urlSettings) || [];
    let best = null;
    for (const s of urls) if (s.u && location.href.includes(s.u) && (!best || s.u.length > best.u.length)) best = s;
    const pick = (a, b, dflt) => (a === undefined || a === null || a === -1 || a === '' ? (b === undefined || b === null || b === '' ? dflt : b) : a);
    const di = d.i || {}, bi = (best && best.i) || {};
    return {
      e: best && best.e !== undefined ? !!best.e : d.e !== false,
      p: pick(bi.p, di.p, 0), s: pick(bi.s, di.s, 32), h: pick(bi.h, di.h, 10), v: pick(bi.v, di.v, 10),
    };
  };
  const send = () => { if (cfg) document.dispatchEvent(new CustomEvent('xvk-config', { detail: JSON.stringify(cfg) })); };
  const load = () => {
    if (!alive()) return;
    // The callback can fire after the extension was reloaded, so everything in it (including
    // chrome.runtime.lastError) has to be guarded too, not just the call that started it.
    const got = (data) => {
      try {
        if (chrome.runtime.lastError || !alive()) return;
        cfg = resolve(data); send();
      } catch (e) { shutdown(); }
    };
    try { chrome.storage.sync.get(['defaultSettings', 'urlSettings'], got); } catch (e) { shutdown(); }
  };
  const onChanged = (_, area) => { if (area === 'sync') load(); };
  function shutdown() {
    if (dead) return;
    dead = true;
    try { document.removeEventListener('xvk-hello', send); } catch (e) {}
    try { removeEventListener('popstate', load); } catch (e) {}
    try { chrome.storage.onChanged.removeListener(onChanged); } catch (e) {}
  }
  document.addEventListener('xvk-hello', send);
  try { chrome.storage.onChanged.addListener(onChanged); } catch (e) { shutdown(); return; }
  addEventListener('popstate', load);
  load();
})();
