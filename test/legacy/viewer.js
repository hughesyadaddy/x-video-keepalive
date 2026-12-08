const h = require('../harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [URL, TAG, W = '2304', H = '1144'] = process.argv.slice(2);
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.setViewport({ width: +W, height: +H, deviceScaleFactor: 1 });
  await page.setUserAgent((await browser.userAgent()).replace('HeadlessChrome', 'Chrome'));
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await sleep(3000);
  // X creates the <video> only on first play: click the picture
  await page.mouse.click(+W / 2, +H / 2);
  await page.waitForSelector('[aria-modal="true"] video', { timeout: 20000 }).catch(() => console.log('no modal video'));
  await sleep(2000);
  const before = await page.evaluate(() => [...document.querySelectorAll('video')].map((v) => { const r = v.getBoundingClientRect(); return { inModal: !!v.closest('[aria-modal="true"]'), rect: [r.left, r.top, r.width, r.height].map(Math.round), style: v.getAttribute('style'), w: v.style.width, h: v.style.height }; }));
  const p = await page.$eval('[aria-modal="true"] video', (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(p.x, p.y); await sleep(200);
  await page.keyboard.press('f'); await sleep(2500);
  await page.mouse.move(p.x + 3, p.y + 3); await sleep(300);
  await page.screenshot({ path: `${TAG}-viewer.png` });
  const after = await page.evaluate(() => {
    const v = document.querySelector('#wffv-windowedFullscreenContainer video');
    if (!v) return 'not windowed';
    const r = v.getBoundingClientRect();
    const cs = getComputedStyle(v);
    const rules = [];
    for (const sh of document.styleSheets) { try { for (const rule of sh.cssRules) if (rule.selectorText && v.matches(rule.selectorText) && /width|height|max-|min-|inset|left|right|top|bottom|transform|position/.test(rule.style.cssText)) rules.push((sh.href || 'inline').slice(-40) + ' | ' + rule.selectorText.slice(0, 80) + ' { ' + rule.style.cssText.slice(0, 200) + ' }'); } catch (e) {} }
    return { rect: [r.left, r.top, r.width, r.height].map(Math.round), inline: v.getAttribute('style'), attrs: { width: v.getAttribute('width'), height: v.getAttribute('height') }, computed: { width: cs.width, height: cs.height, maxWidth: cs.maxWidth, maxHeight: cs.maxHeight, minWidth: cs.minWidth, left: cs.left, top: cs.top, right: cs.right, position: cs.position, objectFit: cs.objectFit, transform: cs.transform, aspectRatio: cs.aspectRatio }, rules, cont: (() => { const c = v.parentElement; const q = c.getBoundingClientRect(); return [q.left, q.top, q.width, q.height].map(Math.round); })() };
  });
  console.log(JSON.stringify({ url: page.url(), before, after }, null, 1));
  await browser.close();
})();
