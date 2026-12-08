// Reddit: wheel-scroll with the pointer resting over a video. Usage: node redscroll.js <url> <content.js or "-" for none>
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const url = process.argv[2] || 'https://www.reddit.com/r/videos/';
const src = process.argv[3] === '-' ? '' : fs.readFileSync(path.resolve(process.argv[3] || path.join(__dirname, '../content.js')), 'utf8');
const DEEP = `(() => { const out = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.tagName === 'VIDEO') out.push(e); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return out.filter((v) => v.getBoundingClientRect().height > 100); })()`;
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, userDataDir: '/tmp/rdprofile2', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const page = await browser.newPage();
  await page.setUserAgent((await browser.version()).replace('HeadlessChrome', 'Chrome').replace(/^/, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ') + ' Safari/537.36');
  if (src) await page.evaluateOnNewDocument(src);
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await sleep(9000);
  await page.evaluate(`(() => { const v = ${DEEP}[0]; v && v.scrollIntoView({ block: 'center' }); })()`); await sleep(2500);
  const state = () => page.evaluate(`(() => ({ y: Math.round(scrollY), vids: ${DEEP}.map((v) => { const r = v.getBoundingClientRect(); return { top: Math.round(r.top), paused: v.paused }; }).slice(0, 3) }))()`);
  let s = await state(); console.log('start', JSON.stringify(s));
  const c = await page.evaluate(`(() => { const v = ${DEEP}[0]; if (!v) return null; const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
  if (!c) { console.log('no video'); await browser.close(); process.exit(2); }
  await page.mouse.move(c.x, c.y); await sleep(300); await sleep(1500);
  console.log('after click', JSON.stringify(await state()));
  const y0 = (await state()).y;
  for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: 120 }); await sleep(500); const q = await state(); console.log('  wheel', i + 1, JSON.stringify(q)); }
  s = await state(); console.log('after 3 wheels over video', JSON.stringify(s), 'moved', s.y - y0);
  console.log('top element at pointer', JSON.stringify(await page.evaluate((p) => document.elementsFromPoint(p.x, p.y).slice(0, 3).map((e) => e.tagName + (e.id ? '#' + e.id : '')), c)));
  console.log('log', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-5))));
  await browser.close(); process.exit(0);
})();
