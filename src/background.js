import { resolveSettings, withSiteEnabled } from './shared/settings.js';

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

// Right-click the toolbar icon (like an ad blocker): one item turns PlayFrame off or on for the site of the current tab.
const MENU_SITE = 'xvk-site';
const MENU_ALL = 'xvk-all';
const hostOfUrl = (url) => {
  try {
    return /^https?:/i.test(url) ? new URL(url).hostname : '';
  } catch (_) {
    return '';
  }
};
const paintMenu = async (tab) => {
  const host = tab && tab.url ? hostOfUrl(tab.url) : '';
  const data = await chrome.storage.sync.get(['defaultSettings', 'urlSettings']);
  const cfg = resolveSettings(data, host, (tab && tab.url) || '');
  try {
    await chrome.contextMenus.update(MENU_SITE, {
      title: host ? (cfg.e ? `Turn off on ${host}` : `Turn on for ${host}`) : 'Turn off on this site',
      enabled: !!host,
    });
    await chrome.contextMenus.update(MENU_ALL, { title: cfg.globalOn ? 'Turn off everywhere' : 'Turn on everywhere' });
  } catch (_) {}
};
const buildMenu = () => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: MENU_SITE, title: 'Turn off on this site', contexts: ['action'] });
    chrome.contextMenus.create({ id: MENU_ALL, title: 'Turn off everywhere', contexts: ['action'] });
    chrome.tabs.query({ active: true, currentWindow: true }, ([t]) => t && paintMenu(t));
  });
};
chrome.runtime.onInstalled.addListener(buildMenu);
chrome.runtime.onStartup.addListener(buildMenu);
chrome.tabs.onActivated.addListener(({ tabId }) => chrome.tabs.get(tabId, (t) => t && paintMenu(t)));
chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === 'complete' && tab.active) paintMenu(tab);
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'sync') return;
  chrome.tabs.query({ active: true, currentWindow: true }, ([t]) => t && paintMenu(t));
});
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const data = await chrome.storage.sync.get(['defaultSettings', 'urlSettings']);
  const d = data.defaultSettings || { e: true, i: { p: 0, s: 32, h: 10, v: 10 } };
  if (info.menuItemId === MENU_ALL) {
    await chrome.storage.sync.set({ defaultSettings: { ...d, e: d.e === false } });
    return;
  }
  const host = tab && tab.url ? hostOfUrl(tab.url) : '';
  if (!host) return;
  const now = resolveSettings(data, host, tab.url).e;
  await chrome.storage.sync.set({ urlSettings: withSiteEnabled(data.urlSettings, host, !now, d.e !== false) });
});
