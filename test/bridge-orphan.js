// bridge.js after the extension is reloaded: the injected script is orphaned and every chrome.* call
// throws "Extension context invalidated". It must go quiet instead of throwing uncaught errors.
const puppeteer = require('puppeteer-core'); const path = require('path'); const fs = require('fs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
const src = fs.readFileSync(path.resolve(__dirname, '..', 'bridge.js'), 'utf8');
(async () => {
  const browser = await puppeteer.launch({ executablePath: process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, args: ['--mute-audio'], defaultViewport: { width: 1200, height: 800 } });
  const run = async (stub) => {
    const page = await browser.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e.message || e)));
    await page.evaluateOnNewDocument((body) => {
      window.__errs = [];
      window.addEventListener('error', (e) => window.__errs.push(String(e.message)));
      window.addEventListener('unhandledrejection', (e) => window.__errs.push('rejection: ' + e.reason));
      window.__cfg = null;
      document.addEventListener('xvk-config', (e) => { window.__cfg = JSON.parse(e.detail); });
      // eslint-disable-next-line no-new-func
      new Function(body)();
    }, stub);
    await page.goto('https://example.com/');
    await page.addScriptTag({ content: src });
    await sleep(300);
    // A retry the way a popstate or the main script's hello event would trigger it.
    await page.evaluate(() => { dispatchEvent(new PopStateEvent('popstate')); document.dispatchEvent(new CustomEvent('xvk-hello')); });
    await sleep(300);
    const inPage = await page.evaluate(() => window.__errs);
    const cfg = await page.evaluate(() => window.__cfg);
    await page.close();
    return { errs: [...errs, ...inPage], cfg };
  };
  // 1. chrome.runtime.id is gone (the usual orphan state) and storage.sync.get throws.
  const a = await run(`window.chrome = { runtime: {}, storage: { sync: { get() { throw new Error('Extension context invalidated.'); } }, onChanged: { addListener() {}, removeListener() {} } } };`);
  check('orphaned context (runtime.id gone) throws nothing uncaught', a.errs.length === 0, a.errs);
  // 2. Even the chrome object throws on access.
  const b = await run(`window.chrome = { get runtime() { throw new Error('Extension context invalidated.'); }, get storage() { throw new Error('Extension context invalidated.'); } };`);
  check('chrome throwing on access throws nothing uncaught', b.errs.length === 0, b.errs);
  // 3. No chrome at all (a page where the extension cannot inject).
  const c = await run(`delete window.chrome;`);
  check('no chrome object throws nothing uncaught', c.errs.length === 0, c.errs);
  // 4. A healthy context still delivers the settings.
  const d = await run(`window.chrome = { runtime: { id: 'x' }, storage: { sync: { get(k, cb) { cb({ defaultSettings: { e: true, i: { p: 2, s: 40, h: 12, v: 8 } } }); } }, onChanged: { addListener() {}, removeListener() {} } } };`);
  check('working context still delivers settings', d.cfg && d.cfg.e === true && d.cfg.p === 2 && d.cfg.s === 40 && d.cfg.h === 12 && d.cfg.v === 8, d.cfg);
  // 5. The storage callback fires after the context died: lastError / runtime access throws inside the callback.
  const e = await run(`let alive = true; window.chrome = { get runtime() { if (!alive) throw new Error('Extension context invalidated.'); return { id: 'x', get lastError() { if (!alive) throw new Error('Extension context invalidated.'); return undefined; } }; }, storage: { sync: { get(k, cb) { setTimeout(() => { alive = false; cb({}); }, 50); } }, onChanged: { addListener() {}, removeListener() {} } } };`);
  check('callback after orphaning throws nothing uncaught', e.errs.length === 0, e.errs);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
