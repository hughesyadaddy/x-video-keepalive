// pointer rests at one spot; the feed scrolls under it (wheel, keyboard, scrollbar-less JS); F when a video is under it. node redf5.js [wheel|key]
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const mode = process.argv[2] || 'wheel';
const DEEP = `(() => { const out = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.tagName === 'VIDEO') out.push(e); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return out; })()`;
(async () => {
  const browser = await require('./harness').launch();
  const page = await browser.newPage();
  await page.setUserAgent((await browser.version()).replace('HeadlessChrome', 'Chrome').replace(/^/, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ') + ' Safari/537.36');
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto('https://www.reddit.com/r/all/', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await sleep(8000);
  await page.mouse.move(600, 400); await page.mouse.move(700, 450);
  let n = 0;
  for (let i = 0; i < 60 && n < 3; i++) {
    if (mode === 'wheel') await page.mouse.wheel({ deltaY: 120 }); else await page.keyboard.press('PageDown');
    await sleep(500);
    const under = await page.evaluate(`(() => { const v = ${DEEP}.find((v) => { const r = v.getBoundingClientRect(); return r.height > 100 && r.left < 700 && r.right > 700 && r.top < 450 && r.bottom > 450; }); return !!v; })()`);
    if (!under) continue;
    n++;
    await sleep(700);
    await page.keyboard.press('f'); await sleep(1000);
    const r = await page.evaluate(() => { const x = document.getElementById('xvk-windowed'); const v = x && x.querySelector('video'); if (!v) return null; const q = v.getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height) }; });
    console.log(mode, 'video under resting pointer => F', JSON.stringify(r), r ? 'OK' : 'FAIL');
    if (!r) console.log('  log', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-3))).slice(0, 500), 'top', JSON.stringify(await page.evaluate(() => document.elementsFromPoint(700, 450).slice(0, 4).map((e) => e.tagName + (e.getAttribute('role') ? '[' + e.getAttribute('role') + ']' : '')))));
    await page.keyboard.press('Escape'); await sleep(500);
    for (let k = 0; k < 4; k++) { await page.mouse.wheel({ deltaY: 200 }); await sleep(200); }
  }
  console.log('tested', n);
  await browser.close(); process.exit(0);
})();
