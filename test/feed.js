// Autoplay-on-scroll feed test; usage: node feed.js [content.js path] [chromium path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, '../content.js')), 'utf8');
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: process.argv[3] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'feed.html'); await sleep(800);
  const st = () => page.evaluate(() => [v1, v2, v3].map((v) => v.paused ? 'P' : 'play').join(' '));
  await page.mouse.move(600, 400);
  for (let i = 0; i < 6; i++) { await page.mouse.wheel({ deltaY: 400 }); await sleep(700); console.log('scroll', (i + 1) * 400, await st()); }
  await page.mouse.wheel({ deltaY: -9999 }); await sleep(600);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('PageDown'); await sleep(900); console.log('pgdn', i + 1, await st()); }
  console.log(JSON.stringify(await page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(0, 14)))); await browser.close(); process.exit(0);
})();
