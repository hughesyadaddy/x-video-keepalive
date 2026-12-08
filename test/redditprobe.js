// Probe: a real signed-in Reddit post with a RedGifs embed, the extension installed, F pressed over it.
// Prints the embed's DOM shape in the post card, the frame/top xvk logs and every pause() with a stack.
const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const POST = process.argv[2] || 'https://www.reddit.com/r/adorableporn/comments/1edg5t8/a_simple_nude_post_today/';
const SPY = `(() => { if (window.__spy) return; window.__spy = []; const t0 = performance.now();
  const L = (e, o) => window.__spy.push(Object.assign({ t: Math.round(performance.now() - t0), e }, o));
  const np = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () { L('pause()', { st: (new Error().stack || '').split('\\n').slice(2, 7).map(s => s.trim().slice(0, 80)) }); return np.apply(this, arguments); };
  for (const ev of ['pause','play','playing','waiting','stalled','emptied','loadeddata']) document.addEventListener(ev, (e) => L('ev:' + ev, { m: e.target.muted, p: e.target.paused }), true);
  L('spy'); })()`;
const SHAPE = `(() => {
  const f = [...document.querySelectorAll('iframe')].find((x) => (x.src || '').includes('redgifs'));
  if (!f) return { iframe: null, n: document.querySelectorAll('iframe').length };
  const chain = []; for (let e = f; e && e !== document.documentElement; e = e.parentElement || (e.getRootNode() instanceof ShadowRoot ? e.getRootNode().host : null)) {
    const cs = getComputedStyle(e);
    chain.push({ tag: e.tagName.toLowerCase(), id: e.id || null, cls: (e.className || '').toString().slice(0, 40), pos: cs.position, ov: cs.overflow, tr: cs.transform, contain: cs.contain, w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height), shadow: !!e.getRootNode().host, attrs: [...e.attributes].map(a => a.name).filter(n => /slot|embed|data-|sandbox|allow|loading/.test(n)).slice(0, 8) });
  }
  return { src: f.src.slice(0, 60), sandbox: f.getAttribute('sandbox'), allow: f.getAttribute('allow'), lazy: f.getAttribute('loading'), chain };
})()`;
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  const rc = path.join(__dirname, 'reddit-cookies.json');
  if (fs.existsSync(rc)) for (const c of JSON.parse(fs.readFileSync(rc, 'utf8'))) await browser.setCookie(c).catch(() => {});
  page.on('console', (m) => { const t = m.text(); if (/xvk/i.test(t)) console.log('  [top] ' + t.slice(0, 160)); });
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36');
  await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  await page.goto(POST, { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(9000);
  console.log('body', (await page.evaluate(() => document.body.innerText)).slice(0, 200).replace(/\n/g, ' | '));
  console.log('title', (await page.title()).slice(0, 80));
  console.log('signed in', await page.evaluate(() => !!document.querySelector('#expand-user-drawer-button, faceplate-dropdown-menu[name=user], [data-testid=user-drawer]')));
  const shape = await page.evaluate(SHAPE);
  console.log('SHAPE', JSON.stringify(shape, null, 1).slice(0, 2000));
  const fr = page.frames().find((f) => f.url().includes('redgifs'));
  if (!fr) { console.log('NO redgifs frame; frames:', page.frames().map(f => f.url().slice(0, 60))); await browser.close(); return; }
  await fr.evaluate(SPY).catch((e) => console.log('spy fail', e.message));
  const st = () => fr.evaluate(() => { const vs = [...document.querySelectorAll('video')]; const v = vs[0]; return v ? { n: vs.length, paused: v.paused, muted: v.muted, t: +v.currentTime.toFixed(1), win: document.documentElement.hasAttribute('data-xvk-windowed'), vw: Math.round(v.getBoundingClientRect().width), vh: Math.round(v.getBoundingClientRect().height) } : { n: 0 }; }).catch((e) => ({ err: e.message }));
  // scroll the embed into view, hover it, play it
  const box = await page.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find((x) => (x.src || '').includes('redgifs')); f.scrollIntoView({ block: 'center' }); const b = f.getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2, w: b.width, h: b.height }; });
  console.log('embed box', JSON.stringify(box));
  await page.mouse.move(box.x, box.y); await sleep(3000);
  console.log('after hover', JSON.stringify(await st()));
  await page.keyboard.press('f');
  for (const d of [400, 900, 1500, 3000]) { await sleep(d); console.log('+' + d, JSON.stringify(await st()), JSON.stringify(await page.evaluate(() => { const f = [...document.querySelectorAll('iframe')].find((x) => (x.src || '').includes('redgifs')); const r = f.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), pos: getComputedStyle(f).position }; }))); }
  console.log('frame spy', JSON.stringify(await fr.evaluate(() => window.__spy), null, 0).replace(/\},\{/g, '},\n{').slice(0, 3000));
  console.log('frame xvk', JSON.stringify(await fr.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur'))).slice(0, 1500));
  console.log('top xvk', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur'))).slice(0, 1500));
  await browser.close();
})();
