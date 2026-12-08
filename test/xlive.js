// Live x.com check on the saved test profile (headless, muted): scroll the home timeline,
// play a video, F in, F out, and report where the page scrolled and what X did to the video.
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = (await browser.pages())[0] || (await browser.newPage());
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto('https://x.com/' + (process.argv[2] || 'home'), { waitUntil: 'domcontentloaded' });
  await sleep(6000);
  console.log('url', page.url());
  const info = () => page.evaluate(() => ({
    y: Math.round(scrollY), de: Math.round(document.documentElement.scrollTop), body: Math.round(document.body.scrollTop),
    win: document.documentElement.hasAttribute('data-xvk-windowed'), vids: document.querySelectorAll('video').length,
    ov: [getComputedStyle(document.documentElement).overflowY, getComputedStyle(document.body).overflowY],
  }));
  console.log('start', await info());
  for (let i = 0; i < 6; i++) { await page.mouse.move(700, 450); await page.mouse.wheel({ deltaY: 500 }); await sleep(700); }
  console.log('scrolled', await info());
  const pos = await page.evaluate(() => {
    const vs = [...document.querySelectorAll('video')].map((v) => ({ v, r: v.getBoundingClientRect() }))
      .filter((o) => o.r.bottom > 80 && o.r.top < innerHeight - 80 && o.r.width > 100);
    if (!vs.length) return null;
    const r = vs[0].r; return [r.left + r.width / 2, r.top + r.height / 2];
  });
  console.log('video at', pos);
  if (!pos) { await page.screenshot({ path: 'xlive.png' }); await browser.close(); process.exit(0); }
  await page.mouse.move(pos[0], pos[1]); await sleep(300);
  await page.mouse.click(pos[0], pos[1]); await sleep(1500);
  const before = await info(); console.log('before F', before);
  await page.keyboard.press('f'); await sleep(2500);
  console.log('windowed', await info(), await page.evaluate(() => { const b = document.getElementById('xvk-windowed'); const v = b && b.querySelector('video'); return v && { paused: v.paused, r: Object.values(v.getBoundingClientRect().toJSON()).map(Math.round).slice(0, 4), vp: [innerWidth, innerHeight] }; }));
  await page.keyboard.press('f'); await sleep(2500);
  const after = await info(); console.log('after F out', after);
  console.log('SCROLL KEPT', before.y === after.y && before.de === after.de && before.body === after.body, JSON.stringify({ before, after }));
  console.log(JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-24))));
  await page.screenshot({ path: 'xlive.png' });
  await browser.close();
  process.exit(0);
})();
