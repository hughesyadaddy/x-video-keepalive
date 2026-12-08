// A Reddit post card in a feed: the site's own player pauses the video after the card re-renders
// (the video left the card) and when the pointer leaves the card. F must leave it playing anyway,
// and your own pause must still work. Usage: node redditcard.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=user-gesture-required'], defaultViewport: { width: 1200, height: 900 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'redditcard.html'); await sleep(1500);
  // the video the player is about: the expanded one once F has moved it out of the card
  const at = () => page.evaluate(() => {
    const box = document.getElementById('xvk-windowed');
    const v = (box && box.querySelector('video')) || document.querySelector('video');
    return { paused: v.paused, muted: v.muted, t: Math.round(v.currentTime * 10) / 10, boxed: !!box, inCard: !!v.closest('post'), cards: [...document.querySelectorAll('post video')].map((x) => x.paused) };
  });
  const first = await page.evaluate(() => { const v = document.querySelector('video'); const b = v.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
  await page.mouse.move(first.x, first.y); await sleep(600);
  let s = await at(); check('the card autoplays on hover', !s.paused, s);
  await page.keyboard.press('f'); await sleep(400);
  s = await at();
  check('F expands the video', s.boxed, s);
  check('F leaves it playing', !s.paused, s);
  await sleep(1600);
  s = await at();
  check('a pause after the card re-renders is undone', !s.paused, s);
  const t1 = s.t; await sleep(1200); s = await at();
  check('it keeps playing', s.t > t1, s);
  check('the other posts stay paused', s.cards.every((p) => p), s);
  // your own pause still works
  await page.keyboard.press(' ');
  await sleep(1200); s = await at();
  check('your pause stays paused', s.paused, s);
  await page.keyboard.press(' '); await sleep(700);
  s = await at(); check('space plays it again', !s.paused, s);
  await page.keyboard.press('Escape'); await sleep(800);
  s = await at(); check('Escape puts it back in the card', s.inCard, s);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
