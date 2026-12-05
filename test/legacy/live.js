const h = require('../harness');
const puppeteer = require('puppeteer-core');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const URL = process.argv[2];
const TAG = process.argv[3] || 'live';
const info = (page) => page.evaluate(() => {
  const vs = [...document.querySelectorAll('video')].map((v) => {
    const r = v.getBoundingClientRect();
    const ch = []; for (let e = v; e && e !== document.body; e = e.parentElement) ch.push(e.tagName + (e.dataset.testid ? '[' + e.dataset.testid + ']' : '') + '@' + getComputedStyle(e).position + '/' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
    return { src: (v.currentSrc || v.src).slice(0, 60), rect: [r.left, r.top, r.width, r.height].map(Math.round), paused: v.paused, muted: v.muted, controls: v.controls, readyState: v.readyState, chain: ch.slice(0, 8) };
  });
  const wffv = [...document.querySelectorAll('[class*="wffv-"]')].map((e) => { const r = e.getBoundingClientRect(); return e.className + ' ' + [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
  return { url: location.href, title: document.title, videos: vs, wffv, xvk: !!window.__xVideoKeepalive, log: (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-15) };
});
(async () => {
  for (const ext of [true, false]) {
    const browser = ext ? await h.launch() : await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, defaultViewport: { width: 1400, height: 900 }, args: ['--mute-audio'] });
    if (!ext) await h.loadCookies(browser);
    const page = await browser.newPage();
    await page.setUserAgent((await browser.userAgent()).replace('HeadlessChrome', 'Chrome'));
    page.on('response', (r) => { if (r.url().startsWith('https://x.com/') && r.request().resourceType() === 'document') console.log('doc', r.status(), r.url().slice(0, 80)); });
    await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 }).catch((e) => console.log('goto', e.message));
    await sleep(4000);
    await page.screenshot({ path: `${TAG}-${ext ? 'ext' : 'bare'}.png` });
    console.log(ext ? '--- WITH extensions' : '--- WITHOUT extensions');
    console.log(JSON.stringify(await info(page), null, 1));
    await browser.close();
  }
})();
