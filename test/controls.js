// Windowed fullscreen control bar: our own slim transparent row (play/mute, timeline, time, exit)
// replaces Chrome's native bar. Checks layout, transparent background, play/mute/seek/exit clicks.
// Usage: node controls.js [chromium path]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/usr/bin/chromium';
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };
const center = (page, sel) => page.$eval(sel, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, left: r.left, right: r.right, width: r.width }; });

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url);
  await sleep(1200);
  const v0 = await center(page, '#a');
  await page.mouse.move(v0.x, v0.y);
  await sleep(100);
  await page.keyboard.press('f');
  await sleep(700);
  const bar = await page.evaluate(() => {
    const box = document.getElementById('xvk-windowed'), v = box && box.querySelector('video'), b = document.getElementById('xvk-ctl');
    if (!v || !b) return null;
    const r = b.getBoundingClientRect(), kids = [...b.children];
    const seek = b.querySelector('[role="slider"]');
    const sr = seek.getBoundingClientRect(), play = kids[0].getBoundingClientRect(), mute = kids[1].getBoundingClientRect(), exit = kids[kids.length - 1].getBoundingClientRect(), time = kids[kids.length - 2].getBoundingClientRect();
    return { controls: v.controls, inBox: box.contains(b), bg: getComputedStyle(b).backgroundColor, h: Math.round(r.height), bottom: Math.round(innerHeight - r.bottom), left: Math.round(r.left), right: Math.round(r.right), seekBetween: sr.left >= mute.right - 1 && sr.right <= time.left + 1 && sr.width > 200, order: kids.map((k) => k.getAttribute('aria-label') || k.getAttribute('role') || k.tagName), exit: exit.width > 0, time: time.width > 0 };
  });
  check('windowed: our bar replaces native controls', !!bar && !bar.controls && bar.inBox, bar);
  check('bar is a slim transparent strip at the bottom', !!bar && bar.h <= 44 && bar.bottom === 0 && bar.left === 0 && bar.right === 1400 && bar.bg === 'rgba(0, 0, 0, 0)', bar);
  check('timeline sits between the controls', !!bar && bar.seekBetween && /(Play|Pause)/.test(bar.order[0]) && /Mute/.test(bar.order[1]) && /Leave/.test(bar.order[bar.order.length - 1]), bar);

  // play / pause button
  let c = await center(page, '#xvk-ctl button[aria-label^="Pause"]');
  await page.mouse.click(c.x, c.y);
  await sleep(250);
  let p = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').paused);
  check('click pause button pauses', p === true, p);
  c = await center(page, '#xvk-ctl button[aria-label^="Play"]');
  await page.mouse.click(c.x, c.y);
  await sleep(300);
  p = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').paused);
  check('click play button plays', p === false, p);

  // mute button
  c = await center(page, '#xvk-ctl button[aria-label^="Mute"]');
  await page.mouse.click(c.x, c.y);
  await sleep(150);
  let m = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').muted);
  check('click mute button mutes', m === true, m);
  await page.mouse.click(c.x, c.y);
  await sleep(150);
  m = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').muted);
  check('click again unmutes', m === false, m);

  // timeline click seeks to the middle
  const sk = await center(page, '#xvk-ctl [role="slider"]');
  const dur = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').duration);
  await page.mouse.click(sk.x, sk.y);
  await sleep(300);
  const t = await page.evaluate(() => { const v = document.getElementById('xvk-windowed').querySelector('video'); return { t: v.currentTime, d: v.duration }; });
  check('click on timeline seeks to the middle', Math.abs(t.t / t.d - 0.5) < 0.08, { t, sk, dur });

  // laying the pointer over the bar must not pause or toggle the video through the page
  const pausedBefore = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').paused);
  await page.mouse.move(sk.x, sk.y);
  await sleep(100);
  const pausedAfter = await page.evaluate(() => document.getElementById('xvk-windowed').querySelector('video').paused);
  check('moving over the bar does not toggle playback', pausedBefore === pausedAfter, { pausedBefore, pausedAfter });

  // exit button leaves windowed and puts native controls back
  c = await center(page, '#xvk-ctl button[aria-label^="Leave"]');
  await page.mouse.click(c.x, c.y);
  await sleep(500);
  const left = await page.evaluate(() => ({ box: !!document.getElementById('xvk-windowed'), bar: !!document.getElementById('xvk-ctl'), ctl: document.querySelector('#a').controls, playing: !document.querySelector('#a').paused }));
  check('click exit leaves windowed, bar gone, native controls restored', !left.box && !left.bar && left.ctl && left.playing, left);
  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
