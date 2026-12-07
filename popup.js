const $ = (id) => document.getElementById(id);
let host = '';
chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
  try { host = new URL(tab.url).hostname; } catch (_) {}
  if (!host) { $('site').disabled = true; $('host').textContent = 'this page'; return; }
  $('host').textContent = host;
  chrome.storage.sync.get(['defaultSettings', 'urlSettings'], (data) => {
    const d = data.defaultSettings || { e: true };
    const s = (data.urlSettings || []).find((x) => x.u === host);
    $('site').checked = s ? s.e !== false : d.e !== false;
  });
});
$('site').onchange = () => {
  chrome.storage.sync.get(['urlSettings'], (data) => {
    const list = (data.urlSettings || []).filter((x) => x.u !== host);
    const old = (data.urlSettings || []).find((x) => x.u === host);
    list.push({ u: host, e: $('site').checked, i: (old && old.i) || {} });
    chrome.storage.sync.set({ urlSettings: list });
  });
};
$('opts').onclick = () => chrome.runtime.openOptionsPage();
