// Per-site on/off rules: host matching, the single toggle helper, defaults.
import { resolveSettings, withSiteEnabled, matchUrlSetting } from '../../src/shared/settings.js';
let bad = 0;
const t = (name, ok, info) => { if (!ok) bad++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };
const r = (data, host) => resolveSettings(data, host, 'https://' + host + '/p');

t('on by default, nothing saved', r({}, 'example.com').e === true);
t('on by default, empty storage object', r({ defaultSettings: { e: true }, urlSettings: [] }, 'news.site').e === true);
t('video-call site stays off by default', r({}, 'meet.google.com').e === false);
t('turn off one site', r({ urlSettings: [{ u: 'example.com', e: false }] }, 'example.com').e === false);
t('a site rule covers its subdomains', r({ urlSettings: [{ u: 'example.com', e: false }] }, 'www.example.com').e === false);
t('x.com rule does not hit box.com', r({ urlSettings: [{ u: 'x.com', e: false }] }, 'box.com').e === true);
t('x.com rule does not hit netflix.com', r({ urlSettings: [{ u: 'x.com', e: false }] }, 'netflix.com').e === true);
t('text rule still matches by address', matchUrlSetting([{ u: 'reddit.com/r/', e: false }], 'https://www.reddit.com/r/videos/').e === false);
t('longest rule wins', r({ urlSettings: [{ u: 'example.com', e: false }, { u: 'www.example.com', e: true }] }, 'www.example.com').e === true);

let l = withSiteEnabled([], 'example.com', false);
t('toggle off stores one entry', l.length === 1 && l[0].u === 'example.com' && l[0].e === false, l);
l = withSiteEnabled(l, 'example.com', true);
t('toggle back on removes the entry (back to default)', l.length === 0, l);
l = withSiteEnabled([], 'meet.google.com', true);
t('turning a call site on stores an override', l.length === 1 && l[0].e === true, l);
l = withSiteEnabled(l, 'meet.google.com', false);
t('turning a call site off again removes it', l.length === 0, l);
l = withSiteEnabled([{ u: 'a.com', e: false, i: { p: 3 } }], 'a.com', true);
t('keeps custom button placement when toggled', l.length === 1 && l[0].i.p === 3 && l[0].e === true, l);
l = withSiteEnabled([], 'a.com', true, false);
t('global off: a site turned on is stored', l.length === 1 && l[0].e === true, l);
process.exit(bad ? 1 : 0);
