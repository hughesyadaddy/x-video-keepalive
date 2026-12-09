// Parity rules the old extensions had, on a plain page (no X, no YouTube): one video at a
// time everywhere, scroll-away pauses even a video you did not start, the expand button sits
// in the video's corner with the configured size/place, click enters, click leaves, and the
// play position survives the round trip. Per-site off hides the button and hands F back.
// Usage: node rules.js ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};
const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return v.isConnected && !v.paused && !v.ended; }, id);
const box = (page, id) => page.$eval('#' + id, (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3, r: [r.left, r.top, r.width, r.height] }; });
const btn = (page) => page.evaluate(() => {
  const b = document.getElementById('xvk-btn');
  if (!b) return null;
  const r = b.getBoundingClientRect();
  return { display: getComputedStyle(b).display, rect: [r.left, r.top, r.width, r.height].map(Math.round), svg: b.querySelector('path').getAttribute('d') };
});
const win = (page) => page.evaluate(() => {
  const b = document.getElementById('xvk-windowed');
  const v = b && b.querySelector('video');
  const r = v && v.getBoundingClientRect();
  return { on: document.documentElement.hasAttribute('data-xvk-windowed'), id: v && v.id, rect: r && [r.left, r.top, r.width, r.height].map(Math.round), vp: [innerWidth, innerHeight], controls: v && v.controls, playing: v && !v.paused };
});
const setCfg = (page, cfg) => page.evaluate((c) => document.dispatchEvent(new CustomEvent('xvk-config', { detail: JSON.stringify(c) })), cfg);

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url);
  await sleep(1200);
  check('loaded', await page.evaluate(() => !!window.__xVideoKeepalive));

  // 1. One video at a time, with no input at all (the old rule ran on every site).
  await page.evaluate(() => { document.querySelectorAll('video').forEach((v) => v.removeAttribute('controls')); });
  // No autoplay: each play() has to follow a click on that video (you started it).
  const clickPlay = async (id) => {
    const r = await page.evaluate((i) => { const e = document.getElementById(i); e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
    await page.mouse.click(r.x, r.y); await sleep(100);
    await page.evaluate((i) => document.getElementById(i).play().catch(() => {}), id);
  };
  await clickPlay('a');
  await sleep(300);
  await clickPlay('b');
  await sleep(400);
  const solo = { a: await playing(page, 'a'), b: await playing(page, 'b') };
  check('starting a second video pauses the first, with no input', solo.b && !solo.a, solo);

  // 2. Scroll-away pauses even a video nobody started by hand.
  await page.evaluate(() => { document.querySelectorAll('video').forEach((v) => v.pause()); window.scrollTo(0, 0); });
  await sleep(300);
  await page.evaluate(() => document.getElementById('a').play().catch(() => {}));
  await sleep(300);
  await page.mouse.move(1300, 860);
  await page.mouse.wheel({ deltaY: 600 });
  await sleep(700);
  check('scrolling a playing video 20% off screen pauses it', !(await playing(page, 'a')), await page.evaluate(() => window.__xvkLog.slice(-5)));

  // 3. The expand button: in the video's corner, the configured size, and it round-trips.
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  const p = await box(page, 'a');
  await page.mouse.move(p.x, p.y);
  await sleep(250);
  let b = await btn(page);
  const inCorner = b && b.display === 'flex' && b.rect[2] === 32 && b.rect[0] >= p.r[0] && b.rect[1] >= p.r[1] && b.rect[0] + b.rect[2] <= p.r[0] + p.r[2] + 1;
  check('expand button appears in the video corner at 32px', !!inCorner, { b, p });

  await setCfg(page, { e: true, p: 2, s: 40, h: 5, v: 5 });
  await page.mouse.move(p.x + 2, p.y + 2);
  await sleep(250);
  b = await btn(page);
  const bottomRight = b && b.rect[2] === 40 && Math.abs(b.rect[0] + 40 - (p.r[0] + p.r[2] - 5)) <= 2 && Math.abs(b.rect[1] + 40 - (p.r[1] + p.r[3] - 5)) <= 2;
  check('corner 2 + 40px + 5px margins puts it bottom right of the video', !!bottomRight, { b, p });
  await setCfg(page, { e: true, p: 0, s: 32, h: 10, v: 10 });
  await page.mouse.move(p.x + 4, p.y + 4);
  await sleep(250);

  await page.evaluate(() => { const v = document.getElementById('a'); v.currentTime = 1.5; v.play().catch(() => {}); });
  await sleep(300);
  b = await btn(page);
  await page.mouse.click(b.rect[0] + b.rect[2] / 2, b.rect[1] + b.rect[3] / 2);
  await sleep(500);
  let w = await win(page);
  const t1 = await page.evaluate(() => document.querySelector('#xvk-windowed video').currentTime);
  check('clicking the button fills the window, keeps playing and keeps the position', w.on && w.id === 'a' && w.rect[2] === w.vp[0] && w.rect[3] === w.vp[1] && w.playing && t1 >= 1.5, { w, t1 });

  b = await btn(page);
  const shrink = b && /M9 4v5H4/.test(b.svg);
  check('while windowed the same button offers leaving', !!shrink && b.display === 'flex', b);
  await page.mouse.click(b.rect[0] + b.rect[2] / 2, b.rect[1] + b.rect[3] / 2);
  await sleep(500);
  w = await win(page);
  const t2 = await page.evaluate(() => document.getElementById('a').currentTime);
  check('clicking it again returns the video where it was, still playing', !w.on && (await playing(page, 'a')) && t2 >= t1, { w, t1, t2 });

  // 4. Per-site off: no button, and F stops expanding (the old options page switch).
  await setCfg(page, { e: false, p: 0, s: 32, h: 10, v: 10 });
  await page.mouse.move(1300, 860);
  await sleep(150);
  await page.mouse.move(p.x, p.y);
  await sleep(300);
  b = await btn(page);
  check('switched off for this site, no button appears', !b || b.display === 'none', b);
  await page.keyboard.press('f');
  await sleep(400);
  check('switched off, F does not expand', !(await win(page)).on);
  await setCfg(page, { e: true, p: 0, s: 32, h: 10, v: 10 });

  // 5. F still works after all that.
  await page.mouse.move(p.x, p.y);
  await sleep(150);
  await page.keyboard.press('f');
  await sleep(500);
  check('F expands after switching back on', (await win(page)).on);
  await page.keyboard.press('Escape');
  await sleep(400);

  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
