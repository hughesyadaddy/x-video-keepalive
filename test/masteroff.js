// defaultSettings.e false must stop solo-pause and autoplay blocking, not only the expand button.
const puppeteer = require('puppeteer-core');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = require('fs').readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || process.env.CHROME || '/usr/bin/google-chrome-stable';

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};
const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return v.isConnected && !v.paused && !v.ended; }, id);
const off = JSON.stringify({ e: false, p: 0, s: 32, h: 10, v: 10 });

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument((cfg) => {
    window.__XVK_PRELOAD_CFG__ = cfg;
  }, off);
  await page.evaluateOnNewDocument(src);
  await page.goto(url);
  await sleep(1500);
  check('extension inactive flag', await page.evaluate(() => window.__xvkActive !== true));

  await page.evaluate(() => { document.querySelectorAll('video').forEach((v) => v.removeAttribute('controls')); });
  const clickPlay = async (id) => {
    const r = await page.evaluate((i) => { const e = document.getElementById(i); const b = e.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, id);
    await page.mouse.click(r.x, r.y);
    await sleep(80);
    await page.evaluate((i) => document.getElementById(i).play().catch(() => {}), id);
  };
  await clickPlay('a');
  await sleep(250);
  await clickPlay('b');
  await sleep(400);
  const both = { a: await playing(page, 'a'), b: await playing(page, 'b') };
  check('global off: two videos can play (no solo-pause)', both.a && both.b, both);

  const soloLogs = await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e === 'solo').length);
  check('global off: no solo log entries', soloLogs === 0, soloLogs);

  await page.keyboard.press('f');
  await sleep(400);
  check('global off: F does not expand', !(await page.evaluate(() => document.documentElement.hasAttribute('data-xvk-windowed'))));

  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });