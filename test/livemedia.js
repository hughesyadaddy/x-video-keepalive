// MediaStream / WebRTC videos are not subject to one-video-at-a-time or autoplay blocking.
// Usage: node livemedia.js ["/path/to/chrome"]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};
const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return v.isConnected && !v.paused && !v.ended; }, id);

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
  await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#0f0';
    ctx.fillRect(0, 0, 16, 16);
    const stream = c.captureStream(10);
    const live = document.getElementById('a');
    live.removeAttribute('src');
    live.srcObject = stream;
    live.play().catch(() => {});
  });
  await sleep(400);
  const clickPlay = async (id) => {
    const r = await page.evaluate((i) => {
      const e = document.getElementById(i);
      const b = e.getBoundingClientRect();
      return { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    }, id);
    await page.mouse.click(r.x, r.y);
    await sleep(100);
    await page.evaluate((i) => document.getElementById(i).play().catch(() => {}), id);
  };
  check('live MediaStream video plays', await playing(page, 'a'));
  await clickPlay('b');
  await sleep(400);
  const both = { a: await playing(page, 'a'), b: await playing(page, 'b') };
  check('starting a file video does not pause the WebRTC one', both.a && both.b, both);
  const blocked = await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e === 'solo' && e.paused === 'a').length);
  check('no solo pause on the live video', blocked === 0, blocked);

  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });