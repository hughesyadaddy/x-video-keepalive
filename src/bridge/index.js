// Settings bridge (isolated world). Main script cannot reach chrome.storage; config is sent as a page event.
import { resolveSettings } from '../shared/settings.js';

(() => {
  const DEFAULTS = { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
  let cfg = null;
  let dead = false;
  const alive = () => {
    if (dead) return false;
    try {
      if (chrome.runtime && chrome.runtime.id) return true;
    } catch (e) {}
    shutdown();
    return false;
  };
  const resolve = (data) => resolveSettings(data, location.hostname, location.href);
  const send = () => {
    if (cfg) document.dispatchEvent(new CustomEvent('xvk-config', { detail: JSON.stringify(cfg) }));
  };
  const load = () => {
    if (!alive()) return;
    const got = (data) => {
      try {
        if (chrome.runtime.lastError || !alive()) return;
        cfg = resolve(data);
        send();
        try {
          chrome.runtime.sendMessage({ xvk: 'badge', host: location.hostname, href: location.href, cfg });
        } catch (_) {}
      } catch (e) {
        shutdown();
      }
    };
    try {
      chrome.storage.sync.get(['defaultSettings', 'urlSettings'], got);
    } catch (e) {
      shutdown();
    }
  };
  const onChanged = (_, area) => {
    if (area === 'sync') load();
  };
  function shutdown() {
    if (dead) return;
    dead = true;
    try {
      document.removeEventListener('xvk-hello', send);
    } catch (e) {}
    try {
      removeEventListener('popstate', load);
    } catch (e) {}
    try {
      chrome.storage.onChanged.removeListener(onChanged);
    } catch (e) {}
  }
  let buf = [];
  let flushTimer = 0;
  const flush = () => {
    flushTimer = 0;
    if (!alive() || !buf.length) return;
    const add = buf;
    buf = [];
    try {
      chrome.storage.local.get('xvkTrace', (d) => {
        try {
          if (chrome.runtime.lastError) return;
          const all = ((d && d.xvkTrace) || []).concat(add).slice(-400);
          chrome.storage.local.set({ xvkTrace: all });
        } catch (e) {}
      });
    } catch (e) {}
  };
  document.addEventListener('xvk-trace', (ev) => {
    try {
      const e = JSON.parse(ev.detail);
      e.f = (window === window.top ? 'top ' : 'frame ') + location.host + location.pathname.slice(0, 40);
      e.at = new Date().toISOString().slice(11, 23);
      buf.push(e);
      if (!flushTimer) flushTimer = setTimeout(flush, 400);
    } catch (e) {}
  });
  document.addEventListener('xvk-hello', send);
  try {
    chrome.storage.onChanged.addListener(onChanged);
  } catch (e) {
    shutdown();
    return;
  }
  addEventListener('popstate', load);
  load();
})();