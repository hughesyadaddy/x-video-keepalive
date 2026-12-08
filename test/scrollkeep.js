// Leaving windowed fullscreen must put the page back at the same scroll position (X's body scrolls, not the document).
// Usage: node scrollkeep.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const layouts = {
    'body scrolls (X)': 'html,body{margin:0;height:100%}body{overflow-y:scroll}',
    'html scrolls': 'html{overflow-y:scroll}body{margin:0}',
    'html hidden, body scrolls': 'html,body{margin:0;height:100%}html{overflow:hidden}body{overflow-y:scroll}',
    'plain document': 'body{margin:0}',
  };
  for (const [name, css] of Object.entries(layouts)) {
    const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
    await page.goto(url + 'scrollkeep.html'); await sleep(500);
    await page.evaluate((c) => { const s = document.createElement('style'); s.textContent = c; document.head.appendChild(s); }, css);
    await page.evaluate(() => { const v = document.getElementById('v1'); v.scrollIntoView({ block: 'center' }); });
    await sleep(300);
    const pos = () => page.evaluate(() => [Math.round(scrollY), Math.round(document.documentElement.scrollTop), Math.round(document.body.scrollTop)]);
    const before = await pos();
    const r = await page.$eval('#v1', (v) => { const b = v.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 3]; });
    await page.mouse.move(r[0], r[1]); await sleep(200);
    await page.keyboard.press('f'); await sleep(500);
    const mid = await page.evaluate(() => !!document.getElementById('xvk-windowed'));
    const atEnter = await pos();
    await page.mouse.wheel({ deltaY: 600 }); await sleep(300);
    const afterWheel = await pos();
    const fill = await page.evaluate(() => { const v = document.querySelector('#xvk-windowed video').getBoundingClientRect(); return [Math.round(v.width), Math.round(v.height), innerWidth, innerHeight, document.documentElement.scrollTop]; });
    check(name + ': entering does not move the page', JSON.stringify(atEnter) === JSON.stringify(before), { before, atEnter });
    check(name + ': wheel does not move the page while windowed', JSON.stringify(afterWheel) === JSON.stringify(before), { before, afterWheel });
    check(name + ': box fills the window', fill[0] >= fill[2] - 20 && fill[1] >= fill[3] - 20, fill);
    await page.keyboard.press('f'); await sleep(500);
    const after = await pos();
    check(name + ': entered windowed', mid, {});
    check(name + ': scrolled before', before.some((n) => n > 500), before);
    check(name + ': same scroll after leaving', JSON.stringify(before) === JSON.stringify(after), { before, after });
    await page.close();
  }
  await browser.close(); console.log(fails ? 'FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
