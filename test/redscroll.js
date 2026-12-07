// Reddit: wheel-scroll with the pointer over a video. Does the page move, and does the video keep playing?
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(process.argv[2] || 'https://www.reddit.com/r/videos/', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await sleep(9000);
  const info = () => page.evaluate(() => { const vs = []; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); r.querySelectorAll('video').forEach((v) => { const q = v.getBoundingClientRect(); vs.push({ top: Math.round(q.top), h: Math.round(q.height), paused: v.paused }); }); }; walk(document); return { y: Math.round(scrollY), vids: vs.filter((v) => v.h > 100).slice(0, 4) }; });
  console.log('start', JSON.stringify(await info()));
  const vb = await page.evaluate(() => { let best = null; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); r.querySelectorAll('video').forEach((v) => { const q = v.getBoundingClientRect(); if (q.height > 100 && q.top >= 0 && q.bottom < innerHeight && !best) best = { x: q.left + q.width / 2, y: q.top + q.height / 2 }; }); }; walk(document); return best; });
  console.log('video centre', vb);
  if (!vb) { await page.screenshot({ path: '/tmp/rd-novid.png' }); await browser.close(); process.exit(0); }
  await page.mouse.move(vb.x, vb.y); await sleep(500);
  for (let i = 0; i < 4; i++) { await page.mouse.wheel({ deltaY: 300 }); await sleep(600); console.log('wheel', i + 1, JSON.stringify(await info())); }
  console.log('elementFromPoint', await page.evaluate((p) => { const e = document.elementsFromPoint(p.x, p.y).slice(0, 4).map((e) => e.tagName + (e.id ? '#' + e.id : '')); return e; }, vb));
  await browser.close(); process.exit(0);
})();
