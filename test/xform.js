const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'xform.html'); await sleep(800);
  await page.mouse.move(200, 150); await sleep(200); await page.keyboard.press('f'); await sleep(700);
  const r = await page.evaluate(() => { const b = document.getElementById('xvk-windowed'); const q = b && b.getBoundingClientRect(); return q && [q.left, q.top, q.width, q.height].map(Math.round); });
  const ok = r && r[0] === 0 && r[1] === 0 && r[2] === 1200 && r[3] === 800;
  console.log((ok ? 'PASS' : 'FAIL') + ' windowed fills the viewport under a transformed body', r);
  await browser.close(); process.exit(ok ? 0 : 1);
})();
