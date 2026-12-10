// Captures 1280x800 store screenshots from the built extension. Usage: node shots.js [chrome path]
const puppeteer = require('puppeteer-core');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = path.resolve(__dirname, '../store');
(async () => {
  const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const { url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true, enableExtensions: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1280, height: 800 },
  });
  const id = await browser.installExtension(path.resolve(__dirname, '..'));
  console.log('extension', id);
  const shot = async (page, name) => { await page.screenshot({ path: path.join(OUT, name), clip: { x: 0, y: 0, width: 1280, height: 800 } }); console.log('wrote', name); };

  const page = await browser.newPage();
  await page.goto(url + 'demo.html');
  await sleep(1200);
  // One video playing (the extension pauses the others), then expand it with F.
  const box = await page.$eval('#a', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(box.x, box.y);
  await page.mouse.click(box.x, box.y);
  await sleep(1500);
  await page.keyboard.press('f');
  await sleep(1500);
  const st1 = await page.evaluate(() => {
    const box = document.getElementById('xvk-windowed'); const b = document.getElementById('xvk-btn');
    const v = document.getElementById('a'); const r = v.getBoundingClientRect();
    return { box: !!box, boxH: box ? box.getBoundingClientRect().height : 0, winH: innerHeight, btn: !!b && getComputedStyle(b).display !== 'none', playing: !v.paused, vw: Math.round(r.width), vh: Math.round(r.height) };
  });
  console.log('state1', JSON.stringify(st1));
  await shot(page, 'shot-1-windowed-fullscreen.png');
  await page.keyboard.press('Escape');
  // Leaving the window re-applies the saved scroll for 2s, which would undo the scroll below.
  await sleep(2400);
  // Expanded photo: same F, same shrink control.
  await page.evaluate(() => window.scrollTo(0, document.getElementById('photo').getBoundingClientRect().top + window.scrollY - 120));
  await sleep(600);
  // The pointer has to land inside the photo and inside the window: a short page cannot scroll it to the top.
  const pic = await page.evaluate(() => {
    const r = document.getElementById('photo').getBoundingClientRect();
    const y = Math.min(Math.max(r.top + Math.min(r.height / 2, 120), 20), innerHeight - 20);
    return { x: r.left + r.width / 2, y, top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight };
  });
  if (pic.top > pic.h - 20) throw new Error('the photo is not in the window: ' + JSON.stringify(pic));
  await page.mouse.move(pic.x, pic.y);
  await sleep(300);
  await page.keyboard.press('f');
  await sleep(1200);
  const st2 = await page.evaluate(() => {
    const b = document.getElementById('xvk-btn'); const box = document.getElementById('xvk-windowed');
    return { box: !!box, btn: !!b && getComputedStyle(b).display !== 'none', h: box ? Math.round(box.getBoundingClientRect().height) : 0 };
  });
  console.log('state2', JSON.stringify(st2));
  await shot(page, 'shot-2-photo-expanded.png');
  await page.keyboard.press('Escape');
  await sleep(500);
  // Settings page: the real options.html, served from the repo root so its script loads, with
  // chrome.storage stubbed before the page script runs (defineProperty: window.chrome is not assignable).
  const opt = await browser.newPage();
  const root = await h.serve(path.resolve(__dirname, '..'));
  await opt.evaluateOnNewDocument(() => {
    const store = { defaultSettings: { e: true, i: { p: 2, s: 40, h: 12, v: 12 } }, urlSettings: [{ u: 'x.com', e: true, i: { p: 0 } }, { u: 'reddit.com', e: true, i: { s: 36 } }] };
    const fake = { storage: { sync: { get: (k, cb) => cb(store), set: (v, cb) => cb && cb() } } };
    try { Object.defineProperty(window, 'chrome', { configurable: true, value: fake }); } catch (e) { window.chrome.storage = fake.storage; }
  });
  await opt.goto(root.url + 'options.html');
  await sleep(900);
  await shot(opt, 'shot-3-settings.png');
  // A plain feed with the extension running: one clip plays, the others stay quiet.
  const feed = await browser.newPage();
  await feed.goto(url + 'demo.html');
  await sleep(1600);
  // Park each clip on a chosen frame so the capture does not land on a trailer title card.
  await feed.evaluate(() => {
    const set = (id, t) => { const v = document.getElementById(id); try { v.currentTime = t; } catch (e) {} };
    set('a', 0.8); set('b', 0.9); set('c', 2.0);
  });
  // Nudge the feed up so the photo post under the clips shows more than sky.
  await feed.evaluate(() => window.scrollBy(0, 90));
  await sleep(200);
  await shot(feed, 'shot-4-feed.png');
  // A different video expanded, so the keys card is not the same frame as the hero card.
  const keys = await browser.newPage();
  await keys.goto(url + 'one.html');
  await sleep(1200);
  const kb = await keys.$eval('#v', (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await keys.mouse.move(kb.x, kb.y);
  await keys.mouse.click(kb.x, kb.y);
  await sleep(1500);
  await keys.keyboard.press('f');
  await sleep(1500);
  const st3 = await keys.evaluate(() => ({ box: !!document.getElementById('xvk-windowed'), playing: !document.getElementById('v').paused }));
  console.log('state3', JSON.stringify(st3));
  await shot(keys, 'shot-5-windowed-keys.png');
  await browser.close();
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
