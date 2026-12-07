// Reddit: walk the feed with real wheel input; for each video that is on screen, move the real mouse in from outside, press F, check it fills, Esc.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = process.argv[2] || 'https://www.reddit.com/r/all/';
const DEEP = `(() => { const out = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.tagName === 'VIDEO') out.push(e); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return out.filter((v) => { const r = v.getBoundingClientRect(); return r.height > 100 && r.top > 0 && r.bottom < innerHeight && r.width > 100; }); })()`;
(async () => {
  const browser = await require('./harness').launch();
  const page = await browser.newPage();
  await page.setUserAgent((await browser.version()).replace('HeadlessChrome', 'Chrome').replace(/^/, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ') + ' Safari/537.36');
  await page.setViewport({ width: 1400, height: 1100 });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await sleep(8000);
  let tested = 0;
  for (let i = 0; i < 40 && tested < 4; i++) {
    await page.mouse.move(20, 300); await page.mouse.wheel({ deltaY: 400 }); await sleep(900);
    const c = await page.evaluate(`(() => { const v = ${DEEP}[0]; if (!v) return null; const r = v.getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.5, w: Math.round(r.width), h: Math.round(r.height) }; })()`);
    if (!c) continue;
    tested++;
    await page.mouse.move(c.x, c.y, { steps: 8 }); await sleep(500);
    const top = await page.evaluate((p) => document.elementsFromPoint(p.x, p.y).slice(0, 3).map((e) => e.tagName), c);
    await page.keyboard.press('f'); await sleep(1000);
    const r = await page.evaluate(() => { const b = document.getElementById('xvk-windowed'); const v = b && b.querySelector('video'); if (!v) return null; const q = v.getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height) }; });
    console.log('video', JSON.stringify(c), 'top', JSON.stringify(top), '=> F', JSON.stringify(r), r && r.w >= 1390 ? 'OK' : 'FAIL');
    if (!r) console.log('  log', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-3))).slice(0, 400));
    await page.keyboard.press('Escape'); await sleep(600);
    await page.evaluate('scrollBy(0, 600)'); await sleep(800);
  }
  console.log('tested', tested);
  await browser.close(); process.exit(0);
})();
