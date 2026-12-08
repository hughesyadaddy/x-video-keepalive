const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = process.argv[3] === '-' ? '' : fs.readFileSync(path.resolve(process.argv[3] || path.join(__dirname, '../content.js')), 'utf8');
const DEEP = `(() => { const out = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.tagName === 'VIDEO') out.push(e); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return out; })()`;
(async () => {
  const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, userDataDir: '/tmp/rdprofile3', args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const page = await browser.newPage();
  await page.setUserAgent((await browser.version()).replace('HeadlessChrome', 'Chrome').replace(/^/, 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) ') + ' Safari/537.36');
  if (src) await page.evaluateOnNewDocument(src);
  await page.goto(process.argv[2] || 'https://www.reddit.com/r/videos/', { waitUntil: 'domcontentloaded', timeout: 45000 }).catch(() => {});
  await sleep(10000);
  const state = () => page.evaluate(`(() => ({ y: Math.round(scrollY), vids: ${DEEP}.map((v) => { const r = v.getBoundingClientRect(); return (r.height > 100 && r.bottom > 0 && r.top < innerHeight ? 'vis' : 'off') + (v.paused ? ':P' : ':play'); }) }))()`);
  await page.mouse.move(700, 450);
  for (let i = 0; i < 8; i++) { await page.mouse.wheel({ deltaY: 400 }); await sleep(900); const s = await state(); console.log('wheel', i + 1, 'y', s.y, s.vids.join(' ')); }
  console.log('log', JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-8))).slice(0, 700));
  await browser.close(); process.exit(0);
})();
