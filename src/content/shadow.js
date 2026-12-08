// Videos inside shadow DOM (Reddit's player, and others).
// document.querySelectorAll cannot see into a shadow root, and `play` does not cross one.
// Every shadow root created from now on is recorded (this script runs at document_start in
// the page's own world), gets the play listener, and is searched with the page itself.
export const roots = new Set();
export const playHooks = [];

export const installShadowHook = () => {
  const nativeAttach = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function () {
    const r = nativeAttach.apply(this, arguments);
    try { roots.add(r); playHooks.forEach((h) => r.addEventListener('play', h, true)); } catch (_) {}
    return r;
  };
};

// Shadow roots the server rendered (declarative shadow DOM) never go through attachShadow,
// so they are found by walking the page for hosts that have an open root.
export const scanRoots = (root) => {
  for (const el of root.querySelectorAll('*')) {
    const r = el.shadowRoot;
    if (!r) continue;
    if (!roots.has(r)) { roots.add(r); try { playHooks.forEach((h) => r.addEventListener('play', h, true)); } catch (_) {} }
    scanRoots(r);
  }
};
export const allVideos = () => {
  try { scanRoots(document); } catch (_) {}
  const out = [...document.querySelectorAll('video')];
  for (const r of roots) {
    if (!r.host || !r.host.isConnected) { roots.delete(r); continue; }
    out.push(...r.querySelectorAll('video'));
  }
  return out;
};
// the parent of a node, stepping out of a shadow root to its host
export const upOne = (n) => n.parentElement || (n.getRootNode() instanceof ShadowRoot ? n.getRootNode().host : null);
// every shadow host a video sits under, innermost first
export const hostsOf = (v) => { const out = []; for (let n = v.getRootNode(); n instanceof ShadowRoot; n = n.host.getRootNode()) out.push(n.host); return out; };
