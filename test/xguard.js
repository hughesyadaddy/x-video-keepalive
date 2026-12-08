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

const raw = require('child_process').execFileSync('node',[path.resolve(__dirname,'../scripts/build.mjs'),'--force-x','--out',path.resolve(__dirname,'.build')]) && fs.readFileSync(path.resolve(__dirname, '.build/content.js'), 'utf8');
const src = raw; // built with --force-x, so the X guard is on for the local page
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

  // 1. The pause X fires 0.1-2.7s after play, in bursts, on an on-screen video you started.
  await startMine(page, 'a');
  await page.evaluate(() => document.getElementById('a').pause());
  await sleep(150);
  const one = await playing(page, 'a');
  await sleep(2400);
  await xPause(page, 'a', 10);
  await sleep(150);
  const burst = await playing(page, 'a');
  check('X auto-pause after play is dropped, single and in a burst', one && burst, { one, burst, log: await lastLog(page) });

  // 2. Your pause still works (Space, the key our handler turns into a real pause).
  const p = await box(page, 'a');
  await page.mouse.move(p.x, p.y);
  await sleep(100);
  await page.keyboard.press('Space');
  await sleep(250);
  const spacePaused = !(await playing(page, 'a'));
  check('your Space pause still pauses', spacePaused, await lastLog(page));

  // 3. A pause arriving within 800ms of a trusted click on that player counts as yours.
  await startMine(page, 'b');
  const q = await box(page, 'b');
  await page.mouse.click(q.x, q.y);
  await sleep(120);
  await xPause(page, 'b');
  await sleep(150);
  const afterClick = !(await playing(page, 'b'));
  check('pause right after your click on the player passes through', afterClick, await lastLog(page));

  // 4. Clicking Like (a click NOT on the player) is not a pause request: the drop stays.
  await startMine(page, 'a');
  await page.mouse.click(1350, 40);
  await sleep(120);
  await xPause(page, 'a');
  await sleep(150);
  check('a click away from the player does not authorise a pause', await playing(page, 'a'), await lastLog(page));

  // 5. Scroll-away teardown must still pause.
  await page.evaluate(() => { function teardown() { document.getElementById('a').pause(); } teardown(); });
  await sleep(150);
  check('scroll-away teardown pause passes', !(await playing(page, 'a')), await lastLog(page));

  // 6. Scrolling the video 20%+ off screen pauses it (the only pause we make ourselves).
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  await startMine(page, 'a');
  await page.mouse.wheel({ deltaY: 500 });
  await sleep(600);
  check('scrolling it off screen pauses it', !(await playing(page, 'a')), await lastLog(page));

  // 7. One video at a time: starting #b pauses #a.
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  await startMine(page, 'a');
  await startMine(page, 'b');
  const solo = { a: await playing(page, 'a'), b: await playing(page, 'b') };
  check('starting another one pauses the first', solo.b && !solo.a, solo);

  // 8. Windowed: no pause at all, and none in the burst after leaving it.
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(300);
  const pb = await box(page, 'b');
  await page.mouse.move(pb.x, pb.y);
  await sleep(100);
  await page.keyboard.press('f');
  await sleep(600);
  const inWin = await page.evaluate(() => document.documentElement.hasAttribute('data-xvk-windowed'));
  await xPause(page, 'b', 3);
  await sleep(150);
  const winPlaying = await playing(page, 'b');
  await page.keyboard.press('f');
  await sleep(400);
  await xPause(page, 'b', 3);
  await sleep(150);
  const afterWin = await playing(page, 'b');
  check('no pause while windowed, and none in the burst after leaving', inWin && winPlaying && afterWin, { inWin, winPlaying, afterWin, log: await lastLog(page) });

  await sleep(3400); // let the windowed burst window close first (EXT_WINDOW_MS + margin)
  // 9. An autoplayed video (no input before play) is the site's business: X's pause lands.
  const auto = await page.evaluate(async () => {
    const v = document.createElement('video');
    v.id = 'auto'; v.muted = true; v.src = 'clip.mp4'; v.style.cssText = 'width:200px;height:120px';
    document.body.insertBefore(v, document.body.firstChild);
    await new Promise((r) => { v.addEventListener('loadeddata', r, { once: true }); v.load(); });
    await v.play(); await new Promise((r) => setTimeout(r, 2000)); // nothing touched for >1.5s
    v.pause();
    await new Promise((r) => setTimeout(r, 100));
    return !v.paused;
  });
  check('an autoplayed video is not protected', auto === false, { playing: auto, log: await lastLog(page) });

  await browser.close();
  srv.close();

  // 10. The hostname regex itself, off the shipped file.
  const line = /\|\| (\/.*\/)\.test\(location\.hostname\)/.exec(fs.readFileSync(path.resolve(__dirname, '../src/content/config.js'), 'utf8').split('\n').find((l) => l.startsWith('export const onX')));
  const re = line && eval(line[1]);
  const yes = ['x.com', 'www.x.com', 'mobile.twitter.com', 'twitter.com'];
  const no = ['notx.com', 'x.com.evil.com', 'xx.com', 'youtube.com', 'localhost'];
  const ok = !!re && yes.every((s) => re.test(s)) && no.every((s) => !re.test(s));
  check('x.com / twitter.com only', ok, { re: String(re), yes, no });

  console.log(fails ? fails + ' FAILED' : 'ALL PASS');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.log('FAIL threw', e && e.message); process.exit(1); });
