// Usage: node fill.js <url> <out.png> -- F over the first video, report how much of the viewport it fills
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {}); await sleep(8000);
  const frames = page.frames(); console.log('frames', frames.map((f) => f.url().slice(0, 70)));
  let box = null;
  for (const f of frames) { const el = await f.$('video'); if (el) { const b = await el.boundingBox(); if (b && b.width > 100) { box = b; break; } } }
  console.log('video box', box);
  if (!box) { await browser.close(); process.exit(0); }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 3); await sleep(500);
  await page.keyboard.press('f'); await sleep(1500);
  for (const f of page.frames()) {
    const r = await f.evaluate(() => { const v = document.querySelector('#xvk-windowed video'); if (!v) return null; const q = v.getBoundingClientRect(); const bx = document.getElementById('xvk-windowed').getBoundingClientRect(); return { vid: [q.left, q.top, q.width, q.height].map(Math.round), box: [bx.left, bx.top, bx.width, bx.height].map(Math.round), win: [innerWidth, innerHeight], fit: getComputedStyle(v).objectFit, src: [v.videoWidth, v.videoHeight] }; }).catch(() => null);
    if (r) console.log('windowed in', f.url().slice(0, 60), JSON.stringify(r));
  }
  await page.screenshot({ path: process.argv[3] });
  await browser.close(); process.exit(0);
})();
