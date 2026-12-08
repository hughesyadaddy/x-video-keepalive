const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36';
const SPY = `(() => { if (window.__spy) return; window.__spy = []; const t0 = performance.now();
  const L = (e, o) => window.__spy.push(Object.assign({ t: Math.round(performance.now() - t0), e }, o));
  const np = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () { L('pause()', { st: (new Error().stack || '').split('\\n').slice(2, 8).map(s => s.trim().slice(0, 90)) }); return np.apply(this, arguments); };
  for (const ev of ['pause','play','emptied','volumechange']) document.addEventListener(ev, (e) => L('ev:' + ev, { m: e.target.muted, p: e.target.paused }), true);
  L('spy'); })()`;
(async () => {
  const browser = await h.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const page = await browser.newPage();
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'reddit-cookies.json'), 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent(UA); await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  await page.goto('https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(8000);
  const pt = await page.evaluate(() => { const p = [...document.querySelectorAll('shreddit-post')].find((x) => /redgifs/.test(x.getAttribute('domain') || '')); p.scrollIntoView({ block: 'center' }); const m = p.querySelector('[slot=post-media-container]'); const b = m.getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; });
  await page.mouse.move(pt.x - 40, pt.y - 40); await page.mouse.move(pt.x, pt.y, { steps: 6 }); await sleep(5000);
  let fr = page.frames().find((f) => f.url().includes('redgifs'));
  console.log('frame', !!fr, fr && fr.url().slice(0, 60));
  if (!fr) { await browser.close(); return; }
  await fr.evaluate(SPY).catch((e) => console.log('spy', e.message));
  const st = () => fr.evaluate(() => { const v = document.querySelector('video'); if (!v) return { no: 1 }; const r = v.getBoundingClientRect(); return { paused: v.paused, muted: v.muted, t: +v.currentTime.toFixed(1), win: document.documentElement.hasAttribute('data-xvk-windowed'), box: !!document.getElementById('xvk-windowed'), w: Math.round(r.width), h: Math.round(r.height), iw: innerWidth, ih: innerHeight }; }).catch((e) => ({ err: e.message }));
  const ifr = () => page.evaluate(() => {
    const all = [...document.querySelectorAll('iframe')];
    const walk = (r) => { for (const e of r.querySelectorAll('*')) { if (e.tagName === 'IFRAME') all.push(e); if (e.shadowRoot) walk(e.shadowRoot); } };
    walk(document);
    const f = all.find((x) => (x.src || '').includes('redgifs'));
    if (!f) return { missing: 1, n: all.length };
    const r = f.getBoundingClientRect();
    return { w: Math.round(r.width), h: Math.round(r.height), pos: getComputedStyle(f).position, z: getComputedStyle(f).zIndex, pop: f.matches(':popover-open'), conn: f.isConnected };
  });
  console.log('before F', JSON.stringify(await st()), JSON.stringify(await ifr()));
  await page.keyboard.press('f');
  for (const d of [500, 1000, 1500, 3000]) { await sleep(d); console.log('+' + d, JSON.stringify(await st()), JSON.stringify(await ifr())); }
  console.log('FRAME SPY', JSON.stringify(await fr.evaluate(() => window.__spy.slice(0, 25)), null, 0).replace(/\},\{/g, '},\n{').slice(0, 2500));
  console.log('FRAME LOG', JSON.stringify(await fr.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur'))).slice(0, 1200));
  console.log('TOP LOG', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur'))).slice(0, 1500));
  await browser.close();
})();
