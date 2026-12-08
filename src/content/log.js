// Debug trail, readable as window.__xvkLog in DevTools. Last 300 entries.
const LOG = (window.__xvkLog = []);
export const log = (e, o) => {
  LOG.push(Object.assign({ t: +(performance.now() / 1000).toFixed(2), e }, o));
  if (LOG.length > 300) LOG.shift();
  try { document.dispatchEvent(new CustomEvent('xvk-trace', { detail: JSON.stringify(LOG[LOG.length - 1]) })); } catch (_) {}
};
export const tag = (el) => (el && el.tagName ? el.tagName + (el.title ? '[' + el.title + ']' : '') : String(el));
