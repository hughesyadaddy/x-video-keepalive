// X remount after F/Esc (Alex's 2026-12-08 log): X mounts a second copy of the video and plays it
// from 0 right after you leave/enter windowed. The video you watch must keep going, the copy must
// not stop it. Based on xguard.js.
// The X rules, headless and muted, on the local page: X's own player only pauses a video
// you started when YOU pause it or when scrolling takes it off screen (FINDINGS.md).
// content.js is injected with its x.com test forced on, so every other line is the shipped
// code; the hostname regex itself is checked separately at the bottom.
// Usage: node xguard.js ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const raw = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const MARK = 'const onX = /(^|\\.)(x|twitter)\\.com$/.test(location.hostname);';
if (!raw.includes(MARK)) {
  console.log('FAIL the onX line moved; update xguard.js before trusting a pass');
  process.exit(1);
}
const src = raw.replace(MARK, 'const onX = true;');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};
const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return v.isConnected && !v.paused && !v.ended; }, id);
const box = (page, id) => page.$eval('#' + id, (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
// A trusted click (so the video counts as one you started) then play, like pressing X's play button.
const startMine = async (page, id) => {
  const p = await box(page, id);
  await page.mouse.click(p.x, p.y);
  await page.evaluate((i) => { const v = document.getElementById(i); v.currentTime = 0; v.play().catch(() => {}); }, id);
  await sleep(250);
};
const xPause = (page, id, times = 1) =>
  page.evaluate((i, n) => { const v = document.getElementById(i); for (let k = 0; k < n; k++) v.pause(); }, id, times);
const lastLog = (page) => page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e === 'pause').slice(-6));

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe,
    headless: true,
    pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url);
  await sleep(1200);
  check('loaded', await page.evaluate(() => !!window.__xVideoKeepalive));
  // no native control bar: a click on the picture must not toggle by itself in this test
  await page.evaluate(() => document.querySelectorAll('video').forEach((v) => { v.removeAttribute('controls'); if (v.id === 'a' || v.id === 'b') { const w = document.createElement('div'); w.setAttribute('data-testid', 'videoPlayer'); v.parentNode.insertBefore(w, v); w.appendChild(v); } }));

  const alive = async (id) => (await playing(page, id));
  const remount = (leaving) => page.evaluate(async () => {
    // what X does: a fresh <video> starts from 0 next to the one you are watching
    const c = document.createElement('video');
    c.id = 'copy'; c.muted = true; c.src = 'clip.mp4'; c.style.cssText = 'width:200px;height:120px';
    document.body.insertBefore(c, document.body.firstChild);
    await new Promise((r) => { c.addEventListener('loadeddata', r, { once: true }); c.load(); });
    c.play().catch(() => {});
  });
  for (const mode of ['leave', 'enter']) {
    await page.evaluate(() => { const c = document.getElementById('copy'); if (c) c.remove(); window.scrollTo(0, 0); });
    await sleep(3600);
    await startMine(page, 'b');
    const pb = await box(page, 'b');
    await page.mouse.move(pb.x, pb.y);
    await sleep(200);
    if (mode === 'enter') {
      await page.keyboard.press('f');
      await remount();
    } else {
      await page.keyboard.press('f');
      await sleep(800);
      await page.keyboard.press('Escape');
      await remount();
    }
    await sleep(2500);
    const out = { b: await alive('b'), copy: await playing(page, 'copy'), log: await page.evaluate(() => window.__xvkLog.slice(-10)) };
    check('after ' + mode + ' windowed the watched video keeps playing, the copy does not', out.b && !out.copy, out);
  }
  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL threw', e && e.message); process.exit(1); });
