// Shrink icon on expanded media, one video playing after an expand (carousel), expanded video is the
// same element as the one in the page, and a stretched embed sits above the site's own top-layer UI.
// Usage: node features.js [chrome path]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };
const center = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
const playing = (page) => page.evaluate(() => [...document.querySelectorAll('video')].filter((v) => !v.paused).map((v) => v.id));

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url + 'features.html');
  await sleep(1200);

  // 1. A picture gets no hover button; F expands it and the shrink icon appears; clicking it leaves.
  let c = await center(page, '#pic');
  await page.mouse.move(c.x, c.y);
  await sleep(300);
  const hoverBtn = await page.evaluate(() => { const b = document.getElementById('xvk-btn'); return !!b && getComputedStyle(b).display !== 'none'; });
  check('no hover button on a normal picture', !hoverBtn, { hoverBtn });
  await page.keyboard.press('f');
  await sleep(800);
  console.log('after F', await page.evaluate(() => ({ box: !!document.getElementById('xvk-windowed'), btn: !!document.getElementById('xvk-btn'), log: window.__xvkLog.slice(-4) })));
  const shrinkBtn = await page.evaluate(() => {
    const b = document.getElementById('xvk-btn');
    const box = document.getElementById('xvk-windowed');
    if (!b || !box) return null;
    const r = b.getBoundingClientRect();
    return { shown: getComputedStyle(b).display !== 'none', inBox: box.contains(b), top: Math.round(r.top), right: Math.round(innerWidth - r.right), label: b.getAttribute('aria-label'), onTop: document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === b };
  });
  check('expanded picture shows the shrink icon, on top, top right', !!shrinkBtn && shrinkBtn.shown && shrinkBtn.inBox && shrinkBtn.onTop && shrinkBtn.top < 40 && shrinkBtn.right < 40, shrinkBtn);
  const bc = await page.evaluate(() => { const r = document.getElementById('xvk-btn').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(bc.x, bc.y);
  await sleep(400);
  const gone = await page.evaluate(() => ({ box: !!document.getElementById('xvk-windowed'), btn: (() => { const b = document.getElementById('xvk-btn'); return !!b && getComputedStyle(b).display !== 'none' && b.isConnected && b.getBoundingClientRect().width > 0 && !b.closest('[popover]:not(:popover-open)'); })() }));
  check('clicking the shrink icon leaves the expanded picture', !gone.box, gone);
  await page.mouse.move(5, 880);
  await sleep(300);

  // 2. Carousel case: you started a, another video (b) autoplays beside it; expanding c leaves only c playing.
  c = await center(page, '#a');
  await page.mouse.click(c.x, c.y - 60); // your click starts a
  await sleep(500);
  await page.evaluate(() => { document.getElementById('a').play(); });
  await sleep(300);
  await page.evaluate(() => { document.getElementById('b').play(); }); // autoplay, not yours: does not stop a
  await sleep(500);
  const before = await playing(page);
  c = await center(page, '#c');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(900);
  const after = await playing(page);
  check('expanding a video leaves only that video playing', after.length === 1 && after[0] === 'c', { before, after });

  // 3. The expanded video is the same element as in the page, and keeps its place when you shrink.
  const same = await page.evaluate(() => {
    const v = document.getElementById('c');
    return { inBox: !!v.closest('#xvk-windowed'), t: v.currentTime };
  });
  await sleep(700);
  await page.keyboard.press('Escape');
  await sleep(700);
  const back = await page.evaluate(() => {
    const v = document.getElementById('c');
    return { inBox: !!v.closest('#xvk-windowed'), same: v === document.getElementById('c'), t: v.currentTime, playing: !v.paused };
  });
  check('same element goes in and out, time carries on, still playing', same.inBox && !back.inBox && back.t >= same.t && back.playing, { same, back });
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.mouse.move(5, 880);

  // 4. An embedded player stretched over the page sits above the site's own top-layer header.
  c = await center(page, '#emb');
  await page.mouse.move(c.x, c.y);
  await sleep(300);
  await page.keyboard.press('f');
  await sleep(1500);
  const emb = await page.evaluate(() => {
    const f = document.getElementById('emb');
    const r = f.getBoundingClientRect();
    return { full: [Math.round(r.width), Math.round(r.height)], vp: [innerWidth, innerHeight], top: document.elementFromPoint(300, 20) === f, popover: f.getAttribute('popover'), open: f.matches(':popover-open') };
  });
  check('stretched embed is above the page header in the top layer', emb.full[0] === emb.vp[0] && emb.full[1] === emb.vp[1] && emb.top && emb.open, emb);
  await page.keyboard.press('Escape');
  await sleep(1200);
  const left = await page.evaluate(() => { const f = document.getElementById('emb'); const r = f.getBoundingClientRect(); return { w: Math.round(r.width), popover: f.getAttribute('popover'), shown: getComputedStyle(f).display }; });
  check('leaving puts the embed back, no popover attribute left', left.w === 480 && left.popover === null && left.shown !== 'none', left);

  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL threw', e && e.message); process.exit(1); });
