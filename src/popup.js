import { resolveSettings } from './shared/settings.js';

const $ = (id) => document.getElementById(id);

let tabUrl = '';
let host = '';

const paint = (cfg) => {
  const siteOn = cfg.e;
  $('status').textContent = siteOn ? 'PlayFrame is on for this tab' : 'PlayFrame is off for this tab';
  $('status').dataset.on = siteOn ? '1' : '0';
  $('global').checked = cfg.globalOn;
  $('site').checked = siteOn;
  const siteLabel = siteOn ? `On for ${host}` : `Off for ${host}`;
  $('site-label').textContent = siteLabel;
  if (cfg.builtinConference && !cfg.hasSiteOverride) {
    $('builtin').hidden = false;
    $('builtin').textContent =
      'This is a video-call site. PlayFrame stays off here unless you turn it on below.';
  } else if (cfg.builtinConference && cfg.hasSiteOverride) {
    $('builtin').hidden = false;
    $('builtin').textContent = 'Video-call site: you overrode the default off setting for this host.';
  } else {
    $('builtin').hidden = true;
  }
};

const load = () =>
  new Promise((resolve) => {
    chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
      try {
        tabUrl = tab.url || '';
        host = new URL(tabUrl).hostname;
      } catch (_) {
        host = '';
      }
      if (!host || !/^https?:/i.test(tabUrl)) {
        $('host').textContent = 'this page';
        $('site').disabled = true;
        $('global').disabled = true;
        $('status').textContent = 'Not a regular web page';
        return resolve();
      }
      $('host').textContent = host;
      chrome.storage.sync.get(['defaultSettings', 'urlSettings'], (data) => {
        paint(resolveSettings(data, host, tabUrl));
        resolve(data);
      });
    });
  });

$('global').addEventListener('change', () => {
  chrome.storage.sync.get(['defaultSettings'], (data) => {
    const d = data.defaultSettings || { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
    chrome.storage.sync.set({ defaultSettings: { ...d, e: $('global').checked } }, () => load());
  });
});

$('site').addEventListener('change', () => {
  chrome.storage.sync.get(['urlSettings'], (data) => {
    const old = (data.urlSettings || []).find((x) => x.u === host);
    const without = (data.urlSettings || []).filter((x) => x.u !== host);
    without.push({ u: host, e: $('site').checked, i: (old && old.i) || {} });
    chrome.storage.sync.set({ urlSettings: without }, () => load());
  });
});

$('opts').addEventListener('click', () => chrome.runtime.openOptionsPage());

load();