// F over an embed you have never clicked into: the browser refuses a play with sound there, so the
// expanded video must fall back to a muted play and keep going (the expand hold must not keep
// unmuting it, which makes Chrome pause it again and leaves nothing playing).
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve(); const other = url.replace('localhost', '127.0.0.1');
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=document-user-activation-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html'); await sleep(800);
  await page.evaluate((u) => { document.getElementById('fr').src = u + 'frame.html?id='; }, other);
  let fr; for (let i = 0; i < 20 && !fr; i++) { await sleep(400); fr = page.frames().find((f) => f.url().endsWith('frame.html?id=')); }
  await fr.evaluate(src); await sleep(800);
  const st = () => fr.evaluate(() => {
    const v = document.getElementById('iv');
    return { paused: v.paused, muted: v.muted, ct: +v.currentTime.toFixed(2), win: document.documentElement.hasAttribute('data-xvk-windowed'), active: navigator.userActivation.hasBeenActive };
  });
  // The browser's own answer in a frame you have never clicked inside: a play with sound is
  // refused with NotAllowedError, a muted one is allowed. This is what Alex's Chrome does with a
  // RedGifs embed in a Reddit post.
  await fr.evaluate(() => {
    const proto = HTMLMediaElement.prototype; const orig = proto.play;
    window.__refused = 0; window.__chromePaused = 0;
    // and Chrome pauses a video that was started muted the moment it is unmuted without a click in its frame
    document.addEventListener('volumechange', (e) => { const v = e.target; if (v instanceof HTMLMediaElement && !v.muted && !v.paused) { window.__chromePaused++; Promise.resolve().then(() => HTMLMediaElement.prototype.pause.call(v)); } }, true);
    proto.play = function () { if (this.paused && !this.muted) { window.__refused++; return Promise.reject(new DOMException('play() failed because the user did not interact with the document first.', 'NotAllowedError')); } return orig.apply(this, arguments); };
  });
  await fr.evaluate(() => document.getElementById('iv').pause());
  const box = await page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
  await page.mouse.move(box.x - 30, box.y - 20); await sleep(200); await page.mouse.move(box.x, box.y, { steps: 5 }); await sleep(900);
  const before = await st(); console.log('before', JSON.stringify(before));
  await page.keyboard.press('f'); await sleep(1200);
  let a = await st();
  check('F expands the embed', a.win, a);
  check('the expanded embed is playing', !a.paused, a);
  check('the expanded embed plays muted instead of stalling', a.muted, a);
  const t = a.ct; await sleep(2000); a = await st();
  const refused = await fr.evaluate(() => window.__refused);
  check('the expand did not keep hammering a refused play with sound', refused <= 3, { refused, chromePaused: await fr.evaluate(() => window.__chromePaused) });
  check('it is still playing two seconds later', !a.paused && a.ct > t, { t, a });
  await page.keyboard.press('Space'); await sleep(900);
  a = await st(); check('Space pauses the expanded embed', a.paused, a);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
