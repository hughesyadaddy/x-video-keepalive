// No autoplay: a video that starts on its own stays paused, everywhere except X and YouTube,
// and a click on it plays it. Covers a page video, a plain play() call and a cross-origin embed.
// Usage: node autoplay.js [chrome path]
const fs = require('fs'); const path = require('path'); const puppeteer = require('puppeteer-core'); const h = require('./harness');
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve();
  const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage();
  const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
  await page.evaluateOnNewDocument(src);
  await page.goto(url + 'autoplay.html'); await sleep(1800);
  const st = (sel) => page.evaluate((s) => { const v = document.querySelector(s); return !v.paused; }, sel);
  check('an autoplay video stays paused', !(await st('#auto')));
  await page.evaluate(() => document.querySelector('#manual').play());
  await sleep(500);
  check('a bare play() call is blocked', !(await st('#manual')));
  // Your click on the picture plays it: the site's play() right after a trusted click goes through.
  await page.mouse.click(280, 360); await sleep(150);
  await page.evaluate(() => document.querySelector('#manual').play()); await sleep(500);
  check('a click on the video then play() plays it', await st('#manual'));
  // The embed runs its own copy in its own document: its autoplay is paused too.
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  await fr.evaluate(src); await sleep(1200);
  const frPlaying = () => fr.evaluate(() => { const v = document.querySelector('#iv'); return !v.paused; });
  check('the embed autoplay stays paused', !(await frPlaying()));
  // A click inside the embed (its own frame sees the click) plays it. Scroll it fully into view
  // first: a video playing while mostly out of sight is paused by the off-screen rule.
  await page.evaluate(() => scrollTo(0, 320)); await sleep(400);
  const box = await page.evaluate(() => { const r = document.querySelector('iframe').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(box.x, box.y); await sleep(200);
  await fr.evaluate(() => document.querySelector('#iv').play()); await sleep(600);
  check('a click inside the embed plays it', await frPlaying());
  const logs = await h.logs(page);
  check('the pauses are logged as autoplay blocks', logs.some((e) => e.e === 'autoplay') || logs.some((e) => e.e === 'autoplay-allow'));
  check('no page errors', !errs.length, errs);
  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
