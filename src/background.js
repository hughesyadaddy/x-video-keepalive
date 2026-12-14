import { resolveSettings } from './shared/settings.js';

const badgeFor = (cfg) => (cfg.e ? '' : 'OFF');

const paintTab = async (tabId, url) => {
  if (!url || !/^https?:/i.test(url)) {
    try {
      await chrome.action.setBadgeText({ tabId, text: '' });
    } catch (_) {}
    return;
  }
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch (_) {
    return;
  }
  const data = await chrome.storage.sync.get(['defaultSettings', 'urlSettings']);
  const cfg = resolveSettings(data, host, url);
  try {
    await chrome.action.setBadgeText({ tabId, text: badgeFor(cfg) });
    if (!cfg.e) await chrome.action.setBadgeBackgroundColor({ tabId, color: '#c62828' });
  } catch (_) {}
};

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  chrome.tabs.query({}, (tabs) => {
    for (const t of tabs) if (t.id && t.url) paintTab(t.id, t.url);
  });
});

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' && tab.url) paintTab(tabId, tab.url);
});

chrome.tabs.onActivated.addListener(({ tabId }) => {
  chrome.tabs.get(tabId, (tab) => {
    if (tab && tab.url) paintTab(tabId, tab.url);
  });
});

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.xvk === 'badge' && sender.tab && sender.tab.id) {
    paintTab(sender.tab.id, msg.href || sender.tab.url);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  chrome.tabs.query({}, (tabs) => {
    for (const t of tabs) if (t.id && t.url) paintTab(t.id, t.url);
  });
});