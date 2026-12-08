const h = require('../harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROT = 'width: 177.8%; height: 56.25%; position: absolute; top: 21.9%; left: -38.9%; transform: rotate(-90deg) scale(1.005); object-fit: cover;';
const FLAT = 'width: 100%; height: 100%; position: absolute; background-color: black; top: 0%; left: 0%; transform: rotate(0deg) scale(1.005);';
const snap = (page) => page.evaluate(() => { const v = document.querySelector('#r'); const r = v.getBoundingClientRect(); return { rect: [r.left, r.top, r.width, r.height].map(Math.round), controls: v.controls, tf: getComputedStyle(v).transform, style: v.getAttribute('style'), windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen'), extra: document.querySelectorAll('#wffv-windowedFullscreenContainer > *').length }; });
(async () => {
  const { srv, url } = await h.serve();
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto(url); await sleep(1500);
  const q = await page.evaluate(() => { const r = document.querySelector('#r').parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(q.x, q.y);
  // record the transform at every animation frame around the F press
  await page.evaluate(() => { window.__frames = []; const v = document.querySelector('#r'); const tick = () => { window.__frames.push(getComputedStyle(v).transform + '|' + document.documentElement.hasAttribute('data-wffv-windowed-fullscreen')); if (window.__frames.length < 600) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await page.keyboard.press('f'); await sleep(1000);
  const out = { rotated: await snap(page) };
  out.frames = await page.evaluate(() => { const f = window.__frames; const first = f.findIndex((x) => x.endsWith('true')); return { firstWindowedFrame: first, atThatFrame: f[first], turnedWhileWindowed: f.filter((x) => x.endsWith('true') && x.startsWith('matrix(0')).length }; });
  await page.screenshot({ path: 'rotated-windowed.png' });
  await page.evaluate((s) => { document.querySelector('#r').style.cssText = s; }, FLAT); await sleep(300);
  out.xFlattened = await snap(page);
  await page.evaluate((s) => { document.querySelector('#r').style.cssText = s; }, ROT); await sleep(300);
  out.xRotatedAgain = await snap(page);
  await page.keyboard.press('Escape'); await sleep(800);
  out.afterEsc = await snap(page);
  // leave via the other extension's own button
  await page.mouse.move(q.x, q.y); await page.keyboard.press('f'); await sleep(1000);
  await page.evaluate(() => document.querySelector('#wffv-windowedFullscreenContainer .wffv-windowedFullscreenButton').click()); await sleep(800);
  out.afterButton = await snap(page);
  const full = (s) => s.rect.join() === '-3,-2,1407,905' || s.rect.join() === '0,0,1400,900';
  const upright = (s) => !/,-?1\.005,|,-1,|,1,/.test(s.tf.replace('matrix(1.005, 0, 0, 1.005', 'ok').replace('matrix(1, 0, 0, 1', 'ok'));
  out.ok = full(out.rotated) && out.rotated.controls && upright(out.rotated) && out.rotated.extra === 2 && full(out.xFlattened) && upright(out.xFlattened) && out.xFlattened.style === FLAT && full(out.xRotatedAgain) && upright(out.xRotatedAgain) && !out.afterEsc.windowed && out.afterEsc.style === ROT && out.afterButton.style === ROT;
  out.log = (await h.logs(page)).filter((e) => e.e === 'unrotate');
  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})();
