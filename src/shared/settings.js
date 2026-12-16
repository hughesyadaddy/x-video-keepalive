// Per-site enable rules shared by the content bridge, popup and background badge.
export const CONFERENCE_HOSTS = [
  'meet.google.com',
  'hangouts.google.com',
  'facetime.apple.com',
  'teams.microsoft.com',
  'teams.live.com',
  'zoom.us',
  'webex.com',
  'whereby.com',
  'meet.jit.si',
  'discord.com',
  'slack.com',
  'around.co',
  'gather.town',
  'chime.aws.amazon.com',
  'daily.co',
  '8x8.vc',
  'gotomeeting.com',
  'bluejeans.com',
  'ringcentral.com',
  'join.skype.com',
  'web.skype.com',
];

export const conferenceHostMatch = (hostname) => {
  const h = String(hostname || '').toLowerCase();
  if (!h) return false;
  return CONFERENCE_HOSTS.some((base) => h === base || h.endsWith('.' + base));
};

const DEFAULT_UI = { p: 0, s: 32, h: 10, v: 10 };

const pick = (a, b, dflt) =>
  a === undefined || a === null || a === -1 || a === ''
    ? b === undefined || b === null || b === ''
      ? dflt
      : b
    : a;

// A saved site is either a bare host ("example.com": that host and its subdomains, never "box.com" for "x.com") or
// free text from the options page ("reddit.com/r/": the address contains it).
const isHostRule = (u) => /^[a-z0-9.-]+$/i.test(u) && u.includes('.');
const hostOf = (href) => { try { return new URL(href).hostname.toLowerCase(); } catch (_) { return ''; } };
const ruleMatches = (u, href) => {
  if (!isHostRule(u)) return href.includes(u);
  const h = hostOf(href), r = u.toLowerCase();
  return h === r || h.endsWith('.' + r);
};

/** Longest `urlSettings[].u` match against `href`: host rules by hostname, other text by substring (options page). */
export const matchUrlSetting = (urlSettings, href) => {
  let best = null;
  for (const s of urlSettings || []) {
    if (!s || !s.u) continue;
    if (ruleMatches(s.u, href) && (!best || s.u.length > best.u.length)) best = s;
  }
  return best;
};

/** The one way to turn PlayFrame on or off for a host (popup and toolbar right-click menu both call it).
 *  Returns the new urlSettings list. Back to the default for that host removes the entry. */
export const withSiteEnabled = (urlSettings, host, on, globalOn = true) => {
  const list = (urlSettings || []).filter((x) => x && x.u);
  const old = list.find((x) => x.u === host);
  const rest = list.filter((x) => x.u !== host);
  const dflt = globalOn && !conferenceHostMatch(host);
  const hasUi = old && old.i && Object.values(old.i).some((v) => v !== undefined && v !== null && v !== '' && v !== -1);
  if (on === dflt && !hasUi) return rest;
  return [...rest, { u: host, e: on, i: (old && old.i) || {} }];
};

export const resolveSettings = (data, hostname, href) => {
  const d = (data && data.defaultSettings) || { e: true, i: { ...DEFAULT_UI } };
  const urls = (data && data.urlSettings) || [];
  const best = matchUrlSetting(urls, href || '');
  const di = d.i || {};
  const bi = (best && best.i) || {};
  const builtinConference = conferenceHostMatch(hostname);
  let e;
  if (best !== null && best.e !== undefined) e = best.e !== false;
  else if (builtinConference) e = false;
  else e = d.e !== false;
  const globalOn = d.e !== false;
  return {
    e,
    globalOn,
    builtinConference,
    hasSiteOverride: best !== null,
    p: pick(bi.p, di.p, 0),
    s: pick(bi.s, di.s, 32),
    h: pick(bi.h, di.h, 10),
    v: pick(bi.v, di.v, 10),
  };
};