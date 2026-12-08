// A cross-origin embed (RedGifs) that a feed covers with its own link: F must expand it, and must leave it
// playing even though Chrome's autoplay rule pauses a muted autoplay video that gets unmuted without a
// gesture in that frame. Usage: node embedpause.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
const COVER = () => {
  document.body.style.position = 'relative';
  const r = document.getElementById('fr').getBoundingClientRect();
  const a = document.createElement('a');
  a.href = '#';
  a.id = 'cover';
  a.style.cssText = 'position:absolute;display:block;z-index:5;left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  document.body.appendChild(a);
};
(async () => {
  const { url } = await h.serve();
  const other = url.replace('localhost', '127.0.0.1');
  // The frame's script, injected by hand: Chrome runs content.js in every frame, puppeteer's
  // evaluateOnNewDocument does not reach a cross-origin one.
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html');
  await page.evaluate((u) => { document.getElementById('fr').src = u + 'frame.html'; }, other);
  await sleep(2000);
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  await fr.evaluate(src); await sleep(500);
  await page.evaluate(COVER); await sleep(200);
  const st = () => fr.evaluate(() => { const v = document.getElementById('iv'); return { paused: v.paused, muted: v.muted, t: Math.round(v.currentTime * 10) / 10, win: document.documentElement.hasAttribute('data-xvk-windowed') }; });
  let s = await st(); check('cross-origin embed autoplays muted', !s.paused && s.muted, s);
  await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('f'); await sleep(2500); s = await st();
  check('F expands it', s.win, s);
  check('F unmutes it', !s.muted, s);
  check('F does not pause it', !s.paused, s);
  const t1 = s.t; await sleep(800); s = await st();
  check('it keeps playing', s.t > t1, s);
  await page.keyboard.press('Escape'); await sleep(800); s = await st();
  check('Escape leaves and it is still playing', !s.win && !s.paused, s);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
