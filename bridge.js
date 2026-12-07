// Lokeyframe settings bridge (isolated world). The main script cannot reach chrome.storage,
// so this reads the settings and hands them over as a page event. Same settings as the old
// "Windowed Fullscreen for Videos": on/off per site, button corner, size and margins.
(() => {
  const DEFAULTS = { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
  let cfg = null;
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
  const load = () => chrome.storage.sync.get(['defaultSettings', 'urlSettings'], (data) => { cfg = resolve(data); send(); });
  document.addEventListener('xvk-hello', send);
  chrome.storage.onChanged.addListener((_, area) => { if (area === 'sync') load(); });
  addEventListener('popstate', load);
  load();
})();
