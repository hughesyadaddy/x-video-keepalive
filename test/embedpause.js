// A cross-origin embed (RedGifs): F expands it and must not pause it. Chrome's real autoplay policy is on
// (no autoplay flag), because unmuting a muted autoplay video without a user gesture in that frame pauses it.
// Usage: node embedpause.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const other = url.replace('localhost', '127.0.0.1');
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html');
  await page.evaluate((u) => { document.getElementById('fr').src = u + 'frame.html'; }, other);
  await sleep(2000);
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  const st = () => fr.evaluate(() => { const v = document.getElementById('iv'); return { paused: v.paused, muted: v.muted, t: Math.round(v.currentTime * 10) / 10, win: document.documentElement.hasAttribute('data-xvk-windowed') }; });
  let s = await st(); check('cross-origin embed autoplays muted', !s.paused && s.muted, s);
  await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('f'); await sleep(2500); s = await st();
  check('F expands it', s.win, s);
  check('F does not pause it', !s.paused, s);
  check('F unmutes it', !s.muted, s);
  const t1 = s.t; await sleep(800); s = await st();
  check('it keeps playing', s.t > t1, s);
  await page.keyboard.press('Escape'); await sleep(800); s = await st();
  check('Escape leaves and it is still playing', !s.win && !s.paused, s);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
