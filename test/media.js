// F / Esc on images and GIFs, one video at a time, and scroll-away pause.
// Usage: node media.js [chrome path]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };
const state = (page) => page.evaluate(() => {
  const b = document.getElementById('xvk-windowed');
  const el = b && b.firstElementChild;
  const r = el && el.getBoundingClientRect();
  return { on: !!b, tag: el && el.tagName, rect: r && [r.left, r.top, r.width, r.height].map(Math.round), vp: [innerWidth, innerHeight], sy: scrollY };
});
const center = (page, id) => page.$eval('#' + id, (e) => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url + 'media.html');
  await sleep(1200);

  // 1. scroll down a bit, hover the PNG, press F: it fills the window; Esc leaves; scroll untouched.
  await page.evaluate(() => scrollTo(0, 500));
  await sleep(300);
  let c = await center(page, 'pic');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(400);
  let s = await state(page);
  check('F over an image expands it to the window', s.on && s.tag === 'IMG' && (s.rect[2] === s.vp[0] || s.rect[3] === s.vp[1]), s);
  await page.keyboard.press('Escape');
  await sleep(400);
  s = await state(page);
  check('Esc leaves, page scroll unchanged', !s.on && s.sy === 500, s);

  // 2. same for the GIF, and F toggles back.
  c = await center(page, 'gif');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(400);
  s = await state(page);
  check('F over a GIF expands it', s.on && s.tag === 'IMG', s);
  await page.keyboard.press('f');
  await sleep(400);
  check('F again leaves', !(await state(page)).on);

  // 2b. a profile picture is never expanded.
  c = await center(page, 'avatar');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(300);
  check('F over a round 64px profile picture does nothing', !(await state(page)).on, await state(page));

  // 2c. a link laid over the picture (Reddit, X feeds) must not stop F.
  await page.evaluate(() => document.getElementById('covered').scrollIntoView({ block: 'center' }));
  await sleep(300);
  c = await center(page, 'covered');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(400);
  s = await state(page);
  check('F works on a picture covered by a link', s.on && s.tag === 'IMG', s);
  // the site opens its own top-layer header after we expanded: ours must end up on top
  await page.evaluate(() => document.getElementById('pop').showPopover());
  await sleep(900);
  const topEl = await page.evaluate(() => { const e = document.elementFromPoint(700, 20); return e && (e.id || e.tagName); });
  check('a header the page opens later does not paint over the expanded picture', topEl !== 'pop', topEl);
  await page.keyboard.press('Escape');
  await sleep(300);
  await page.evaluate(() => document.getElementById('pop').hidePopover());

  // 3. over empty page, F does nothing.
  await page.mouse.move(5, 5);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(300);
  check('F over nothing does nothing', !(await state(page)).on);

  // 4. a video still takes F as before.
  await page.evaluate(() => scrollTo(0, 500));
  await sleep(300);
  c = await center(page, 'a');
  await page.mouse.move(c.x, c.y);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(500);
  s = await state(page);
  check('F over a video still windows the video', s.on && s.tag === 'VIDEO', s);
  await page.keyboard.press('Escape');
  await sleep(400);

  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
