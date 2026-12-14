// Conference host list and default-off resolve rules.
import { conferenceHostMatch, resolveSettings, CONFERENCE_HOSTS } from '../../src/shared/settings.js';

let bad = 0;
const fail = (m) => { bad++; console.log('FAIL ' + m); };

const samples = [
  ['meet.google.com', true],
  ['app.zoom.us', true],
  ['teams.microsoft.com', true],
  ['example.com', false],
  ['www.youtube.com', false],
];
for (const [h, want] of samples) {
  const got = conferenceHostMatch(h);
  if (got !== want) { fail('conferenceHostMatch(' + h + ')=' + got + ' want ' + want); continue; }
  console.log('PASS conferenceHostMatch ' + h);
}

const offMeet = resolveSettings({ defaultSettings: { e: true } }, 'meet.google.com', 'https://meet.google.com/x');
if (offMeet.e !== false) fail('meet defaults off');
else console.log('PASS meet defaults off');

const onMeet = resolveSettings(
  { defaultSettings: { e: true }, urlSettings: [{ u: 'meet.google.com', e: true }] },
  'meet.google.com',
  'https://meet.google.com/x',
);
if (!onMeet.e) fail('meet override on');
else console.log('PASS meet override on');

const globalOff = resolveSettings({ defaultSettings: { e: false } }, 'example.com', 'https://example.com/');
if (globalOff.e !== false) fail('global off');
else console.log('PASS global off disables ordinary site');

const globalOffSiteOn = resolveSettings(
  { defaultSettings: { e: false }, urlSettings: [{ u: 'example.com', e: true }] },
  'example.com',
  'https://example.com/',
);
if (!globalOffSiteOn.e) fail('per-site on when global off');
else console.log('PASS per-site on when global off');

if (CONFERENCE_HOSTS.length < 18) fail('CONFERENCE_HOSTS unexpectedly short');
else console.log('PASS CONFERENCE_HOSTS length ' + CONFERENCE_HOSTS.length);

process.exit(bad ? 1 : 0);