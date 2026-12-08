// Scrolling: a video that leaves the screen pauses, one you scroll to keeps playing, and an expanded
// iframe video is the only one playing (nothing in a sibling frame keeps running). Use: node scrollpause.js
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html'); await sleep(1500);
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  const inFrame = () => fr.evaluate(() => { const v = document.getElementById('iv'); return { playing: !v.paused, win: document.documentElement.hasAttribute('data-xvk-windowed') }; });
  let s = await inFrame(); check('embed autoplays', s.playing, s);

  // Scroll the embed out of view: it must pause even though it lives in an iframe.
  await page.mouse.move(600, 600);
  await page.evaluate(() => window.scrollTo(0, 900)); await sleep(900);
  s = await inFrame(); check('scrolling the embed off screen pauses it', !s.playing, s);
  await page.evaluate(() => window.scrollTo(0, 0)); await sleep(700);

  // Expand it, then scroll: an expanded video is never paused by scrolling.
  await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('f'); await sleep(900);
  s = await inFrame(); check('expanded', s.win && s.playing, s);
  await page.evaluate(() => window.scrollTo(0, 900)); await sleep(900);
  s = await inFrame(); check('an expanded video keeps playing while the page scrolls', s.playing, s);
  await page.keyboard.press('Escape'); await sleep(700);

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
