// Real Reddit feed, two RedGifs embeds. V=A: click first then F. V=B: hover 1, hover 2, F on 2. V=C: hover 1, scroll to 2, F on 2.
const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36';
const V = process.argv[2] || 'A';
const SPY = `(() => { if (window.__spy) return; window.__spy = []; const t0 = performance.now(); const L = (e, o) => window.__spy.push(Object.assign({ t: Math.round(performance.now() - t0), e }, o));
  const np = HTMLMediaElement.prototype.pause; HTMLMediaElement.prototype.pause = function () { L('pause()', { st: (new Error().stack || '').split('\\n').slice(2, 7).map(s => s.trim().slice(0, 90)) }); return np.apply(this, arguments); };
  for (const ev of ['pause','play']) document.addEventListener(ev, (e) => L('ev:' + ev, { m: e.target.muted }), true); })()`;
(async () => {
  const browser = await h.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const page = await browser.newPage();
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'reddit-cookies.json'), 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent(UA); await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  await page.goto('https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(8000);
  const posts = await page.evaluateHandle(() => [...document.querySelectorAll('shreddit-post')].filter((p) => /redgifs/.test(p.getAttribute('domain') || '')).slice(0, 2));
  const cardAt = async (i) => page.evaluate((i) => { const p = [...document.querySelectorAll('shreddit-post')].filter((x) => /redgifs/.test(x.getAttribute('domain') || ''))[i]; p.scrollIntoView({ block: 'center' }); const b = p.querySelector('[slot=post-media-container]').getBoundingClientRect(); return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) }; }, i);
  const rg = () => page.frames().filter((f) => f.url().includes('redgifs'));
  const st = (fr) => fr.evaluate(() => { const v = document.querySelector('video'); if (!v) return { no: 1 }; return { paused: v.paused, muted: v.muted, t: +v.currentTime.toFixed(1), win: document.documentElement.hasAttribute('data-xvk-windowed') }; }).catch((e) => ({ err: e.message }));
  let c0 = await cardAt(0);
  await page.mouse.move(c0.x - 30, c0.y - 60); await page.mouse.move(c0.x, c0.y, { steps: 5 }); await sleep(4500);
  const f0 = rg()[0]; await f0.evaluate(SPY);
  console.log('card0 playing?', JSON.stringify(await st(f0)));
  let target = f0;
  if (V === 'A') { await page.mouse.click(c0.x, c0.y); await sleep(1200); console.log('after click', JSON.stringify(await st(f0))); }
  if (V === 'B' || V === 'C') {
    const c1 = await cardAt(1);
    await page.mouse.move(c1.x - 30, c1.y - 60); await page.mouse.move(c1.x, c1.y, { steps: 5 }); await sleep(4500);
    const f1 = rg().find((f) => f !== f0); await f1.evaluate(SPY);
    await sleep(2000);
    console.log('card0', JSON.stringify(await st(f0)), 'card1', JSON.stringify(await st(f1)));
    target = f1;
  }
  console.log('before F', JSON.stringify(await st(target)));
  await page.keyboard.press('f');
  for (const d of [500, 800]) { await sleep(d); console.log('+' + d, JSON.stringify(await st(target))); }
  const W = await page.evaluate(() => [innerWidth, innerHeight]);
  for (let i = 0; i < 6; i++) { await page.mouse.move(W[0] / 2 + i * 7, W[1] / 2 + i * 5); await sleep(150); }
  console.log('after mouse moves', JSON.stringify(await st(target)));
  for (let i = 0; i < 4; i++) { await page.mouse.wheel({ deltaY: 120 }); await sleep(200); }
  console.log('after wheel', JSON.stringify(await st(target)));
  await page.mouse.move(5, 5, { steps: 4 }); await sleep(800);
  console.log('after pointer to corner', JSON.stringify(await st(target)));
  await page.mouse.move(W[0] / 2, W[1] / 2, { steps: 4 }); await sleep(1200);
  console.log('after pointer back', JSON.stringify(await st(target)));
  console.log('SPY', JSON.stringify(await target.evaluate(() => window.__spy)).replace(/\},\{/g, '},\n{').slice(0, 2500));
  console.log('XVK', JSON.stringify(await target.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur'))).slice(0, 800));
  await browser.close();
})();
