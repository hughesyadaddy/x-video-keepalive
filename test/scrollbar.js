// Windowed must fill the whole viewport even when the page has a visible scrollbar.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, '../content.js')), 'utf8');
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: process.argv[3] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, ignoreDefaultArgs: ['--hide-scrollbars'], args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--disable-features=OverlayScrollbar,OverlayScrollbarFlashAfterAnyScrollUpdate'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url); await sleep(800);
  const sb = await page.evaluate(() => innerWidth - document.documentElement.clientWidth);
  await page.mouse.move(200, 150); await sleep(200); await page.keyboard.press('f'); await sleep(700);
  const r = await page.evaluate(() => { const q = document.getElementById('xvk-windowed').getBoundingClientRect(); return { box: [q.left, q.top, q.width, q.height].map(Math.round), scrollbar: innerWidth - document.documentElement.clientWidth, y0: scrollY }; });
  await page.mouse.wheel({ deltaY: 500 }); await sleep(300);
  const y1 = await page.evaluate(() => scrollY);
  await page.keyboard.press('Escape'); await sleep(500);
  const after = await page.evaluate(() => ({ attr: document.documentElement.hasAttribute('data-xvk-windowed'), sb: innerWidth - document.documentElement.clientWidth }));
  console.log('scrollbar width before', sb, '| windowed', JSON.stringify(r), '| scrollY after wheel', y1, '| after leave', JSON.stringify(after));
  const ok = r.box[2] === 1200 && r.box[3] === 800 && r.scrollbar === 0 && y1 === r.y0 && !after.attr && after.sb === sb;
  console.log((ok ? 'PASS' : 'FAIL') + ' fills viewport, no scrollbar, page locked, restored on leave');
  await browser.close(); process.exit(ok ? 0 : 1);
})();
