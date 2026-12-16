// Off-screen pause policy: over 70% off screen pauses, except where the page is a watch layout (one big player with
// content under it). A feed of players always pauses, including a feed of wide ones.
// Usage: node watchlayout.js [chrome]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const open = async (m, vp) => {
    const page = await browser.newPage(); if (vp) await page.setViewport(vp);
    await page.evaluateOnNewDocument(src);
    const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await page.bringToFront();
    await page.goto(url + 'watchlayout.html?m=' + m); await sleep(900); return page;
  };
  const start = async (page, id) => {
    const r = await page.evaluate((i) => { const b = document.getElementById(i).getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
    await page.mouse.click(r.x, r.y); await sleep(100);
    await page.evaluate((i) => document.getElementById(i).play().catch(() => {}), id); await sleep(400);
  };
  const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return !v.paused && !v.ended; }, id);
  const scroll = async (page, y) => { await page.evaluate((s) => scrollTo(0, s), y); await sleep(900); };

  // Feed: 480x270 player, video top at 40.
  let page = await open('feed');
  await start(page, 'a'); check('feed: playing', await playing(page, 'a'));
  await scroll(page, 40 + 135); check('feed: 50% off screen keeps playing', await playing(page, 'a'));
  await scroll(page, 40 + 200); check('feed: 74% off screen pauses', !(await playing(page, 'a')), await page.evaluate(() => window.__xvkLog.slice(-4)));
  await page.close();

  // Watch layout: one 960x540 player, a page of comments under it.
  page = await open('watch');
  await start(page, 'a'); check('watch: playing', await playing(page, 'a'));
  await scroll(page, 700); check('watch: scrolled to the comments (fully off screen) keeps playing', await playing(page, 'a'), await page.evaluate(() => window.__xvkLog.slice(-4)));
  await scroll(page, 1500); check('watch: still playing far down the page', await playing(page, 'a'));
  await page.close();

  // Small player alone on a long page is not a watch layout.
  page = await open('small');
  await start(page, 'a'); await scroll(page, 700);
  check('small player on a long page pauses when scrolled away', !(await playing(page, 'a')));
  await page.close();

  // A feed of wide players: each is big, but there are others like it, so it is a feed.
  page = await open('bigfeed');
  await start(page, 'a'); await scroll(page, 700);
  check('feed of wide players pauses the one scrolled away', !(await playing(page, 'a')), await page.evaluate(() => window.__xvkLog.slice(-4)));
  await page.close();

  // The same watch page in a narrow window: the player fills the width, content under it.
  page = await open('watch', { width: 700, height: 900 });
  await start(page, 'a'); await scroll(page, 700);
  check('watch layout also holds in a narrow window', await playing(page, 'a'));
  await page.close();

  // Starting a new video pauses the old one even though neither is windowed.
  page = await open('feed');
  await start(page, 'a'); await start(page, 'b');
  check('starting a second video pauses the first', !(await playing(page, 'a')) && (await playing(page, 'b')));
  await browser.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL threw ' + e.message); process.exit(1); });
