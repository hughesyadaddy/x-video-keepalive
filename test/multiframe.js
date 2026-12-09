// Videos in separate cross-origin embeds (several RedGifs on a Reddit feed): only one plays at a time across frames,
// and one scrolled out of sight is paused. Usage: node multiframe.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const other = url.replace('localhost', '127.0.0.1');
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed2.html');
  await page.evaluate((u) => { for (const id of ['a', 'b', 'c']) document.getElementById(id).src = u + 'frame.html?' + id; }, other);
  await sleep(2500);
  const frs = {}; for (const id of ['a', 'b', 'c']) { frs[id] = page.frames().find((f) => f.url().endsWith('frame.html?' + id)); await frs[id].evaluate(src); }
  await sleep(1200);
  const st = async (id) => frs[id].evaluate(() => { const v = document.getElementById('iv'); return !v.paused; });
  const play = (id) => frs[id].evaluate(() => document.getElementById('iv').play());
  let s = { a: await st('a'), b: await st('b'), c: await st('c') };
  check('at most one of the visible embeds plays', !(s.a && s.b), s);
  check('the embed below the fold is not playing', !s.c, s);
  await page.mouse.click(300, 100); await sleep(100);
  await play('a'); await sleep(900);
  s = { a: await st('a'), b: await st('b') };
  check('playing A leaves only A playing', s.a && !s.b, s);
  await page.mouse.click(300, 400); await sleep(100);
  await play('b'); await sleep(900);
  s = { a: await st('a'), b: await st('b') };
  check('playing B (your click) pauses A', !s.a && s.b, s);
  await page.evaluate(() => scrollTo(0, 1500)); await sleep(1200);
  s = { a: await st('a'), b: await st('b'), c: await st('c') };
  check('scrolling B out of sight pauses it', !s.b, s);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
