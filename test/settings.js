// The real extension (bridge + options page + content script) in headless Chrome: per-site on/off and button corner/size.
const puppeteer = require('puppeteer-core'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, enableExtensions: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const id = await browser.installExtension(path.resolve(__dirname, '..'));
  const set = async (obj) => { const o = await browser.newPage(); await o.goto(`chrome-extension://${id}/options.html`); await o.evaluate((x) => new Promise((r) => chrome.storage.sync.set(x, r)), obj); await o.close(); };
  const probe = async () => {
    const page = await browser.newPage(); await page.goto(url); await sleep(1200);
    await page.mouse.move(200, 150); await sleep(500);
    const b = await page.evaluate(() => { const x = document.getElementById('xvk-btn'); if (!x) return null; const q = x.getBoundingClientRect(); return { d: getComputedStyle(x).display, l: Math.round(q.left), t: Math.round(q.top), w: Math.round(q.width) }; });
    const v = await page.$eval('#a', (e) => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map(Math.round); });
    await page.keyboard.press('f'); await sleep(600);
    const win = await page.evaluate(() => document.documentElement.hasAttribute('data-xvk-windowed'));
    await page.close(); return { b, v, win };
  };
  let r = await probe();
  check('defaults: button top right, 32px, F works', r.b && r.b.d !== 'none' && r.b.w === 32 && r.b.t === r.v[1] + 10 && r.b.l === r.v[2] - 32 - 10 && r.win, r);
  await set({ defaultSettings: { e: true, i: { p: 3, s: 48, h: 20, v: 15 } } });
  r = await probe();
  check('corner 3 (bottom left), size 48, margins 20/15', r.b && r.b.w === 48 && r.b.l === r.v[0] + 20 && r.b.t === r.v[3] - 15 - 48, r);
  await set({ defaultSettings: { e: true, i: { p: 0, s: 32, h: 10, v: 10 } }, urlSettings: [{ u: 'localhost', e: false, i: {} }] });
  r = await probe();
  check('site switched off: no button, F does nothing', (!r.b || r.b.d === 'none') && !r.win, r);
  await set({ urlSettings: [{ u: 'localhost', e: true, i: { p: 1 } }] });
  r = await probe();
  check('site override: top left, F works', r.b && r.b.l === r.v[0] + 10 && r.win, r);
  await set({ defaultSettings: { e: false, i: { p: 0, s: 32, h: 10, v: 10 } }, urlSettings: [] });
  r = await probe();
  check('global off: no button, F does nothing, solo off', (!r.b || r.b.d === 'none') && !r.win, r);
  await set({ defaultSettings: { e: true, i: { p: 0, s: 32, h: 10, v: 10 } }, urlSettings: [] });
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
