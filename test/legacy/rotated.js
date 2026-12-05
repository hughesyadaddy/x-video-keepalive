const h = require('../harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { srv, url } = await h.serve();
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto(url); await sleep(1500);
  const before = await page.$eval('#r', (v) => v.getAttribute('style'));
  const q2 = await page.evaluate(() => { const r = document.querySelector('#r').parentElement.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(q2.x, q2.y); await sleep(100);
  await page.keyboard.press('f'); await sleep(1200);
  const win = await page.evaluate(() => { const v = document.querySelector('#wffv-windowedFullscreenContainer video'); const r = v.getBoundingClientRect(); const bar = document.getElementById('xvk-bar'); return { id: v.id, rect: [r.left, r.top, r.width, r.height].map(Math.round), controls: v.controls, paused: v.paused, bar: bar && bar.getBoundingClientRect().toJSON(), barText: bar && bar.textContent }; });
  await page.mouse.move(700, 870); await sleep(100);
  await page.screenshot({ path: 'rotated-windowed.png' });
  // click the bar's play button: should pause
  const pb = await page.evaluate(() => { const b = document.querySelector('#xvk-bar button'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(pb.x, pb.y); await sleep(300);
  const afterPlayClick = await page.$eval('#r', (v) => ({ paused: v.paused, windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen') }));
  // click the bar's exit button
  const xb = await page.evaluate(() => { const bs = document.querySelectorAll('#xvk-bar button'); const r = bs[bs.length - 1].getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(xb.x, xb.y); await sleep(800);
  const afterExit = await page.$eval('#r', (v) => ({ style: v.getAttribute('style'), controls: v.controls, windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen'), bar: !!document.getElementById('xvk-bar') }));
  // F then Escape route
  await page.mouse.move(q2.x, q2.y); await page.keyboard.press('f'); await sleep(1000);
  const again = await page.evaluate(() => ({ bar: !!document.getElementById('xvk-bar'), controls: document.querySelector('#r').controls }));
  await page.keyboard.press('Escape'); await sleep(800);
  const afterEsc = await page.$eval('#r', (v) => ({ style: v.getAttribute('style'), controls: v.controls, bar: !!document.getElementById('xvk-bar'), windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen') }));
  console.log(JSON.stringify({ before, win, afterPlayClick, afterExit, again, afterEsc, styleRestored: afterExit.style === before && afterEsc.style === before }, null, 1));
  await browser.close(); srv.close();
})();
