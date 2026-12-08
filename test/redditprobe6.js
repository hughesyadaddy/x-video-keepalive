// Variations on a real Reddit feed: click the embed first (A), F while a second embed plays (C).
const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36';
const V = process.argv[2] || 'A';
(async () => {
  const browser = await h.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const page = await browser.newPage();
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'reddit-cookies.json'), 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent(UA); await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  await page.goto('https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(8000);
  const cards = await page.evaluate(() => [...document.querySelectorAll('shreddit-post')].filter((p) => /redgifs/.test(p.getAttribute('domain') || '')).slice(0, 3).map((p) => { p.scrollIntoView({ block: 'center' }); const b = p.querySelector('[slot=post-media-container]').getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; }));
  console.log('cards', JSON.stringify(cards));
  const frames = () => page.frames().filter((f) => f.url().includes('redgifs'));
  const st = (i) => frames()[i].evaluate(() => { const v = document.querySelector('video'); const r = v.getBoundingClientRect(); return { paused: v.paused, muted: v.muted, t: +v.currentTime.toFixed(1), win: document.documentElement.hasAttribute('data-xvk-windowed'), w: Math.round(r.width), h: Math.round(r.height) }; }).catch((e) => ({ err: e.message }));
  const c0 = cards[0];
  await page.mouse.move(c0.x - 30, c0.y - 60); await page.mouse.move(c0.x, c0.y, { steps: 5 }); await sleep(4500);
  console.log('n frames', frames().length, 'state0', JSON.stringify(await st(0)));
  if (V === 'A') { await page.mouse.click(c0.x, c0.y); await sleep(1500); console.log('after click', JSON.stringify(await st(0))); }
  if (V === 'C' && cards[1]) { await page.mouse.move(cards[1].x, cards[1].y, { steps: 5 }); await sleep(2500); console.log('two playing', JSON.stringify(await st(0)), JSON.stringify(await st(1))); await page.mouse.move(c0.x, c0.y, { steps: 5 }); await sleep(800); }
  await page.keyboard.press('f');
  for (const d of [500, 1500, 3000]) { await sleep(d); console.log('+' + d, JSON.stringify(await st(0))); }
  await browser.close();
})();
