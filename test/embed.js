// Video inside an iframe (RedGifs-style embed): autoplay survives, F and the button expand the iframe.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(process.argv[2] || path.join(__dirname, '../content.js')), 'utf8');
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: process.argv[3] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html'); await sleep(1500);
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  const iv = () => fr.evaluate(() => ({ playing: !document.getElementById('iv').paused, ext: !!window.__xVideoKeepalive, win: document.documentElement.hasAttribute('data-xvk-windowed') }));
  const ifr = () => page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); });
  let s = await iv(); check('script runs inside the iframe', s.ext, s); check('iframe video does not autoplay (no autoplay)', !s.playing, s);
  await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('f'); await sleep(800);
  s = await iv(); let r = await ifr();
  check('F over the iframe expands it to the viewport', s.win && r[0] === 0 && r[1] === 0 && r[2] === 1200 && r[3] === 800, { s, r });
  check('still playing while expanded', s.playing, s);
  await page.keyboard.press('Escape'); await sleep(800);
  s = await iv(); r = await ifr();
  check('Escape restores the iframe', !s.win && r[2] === 480 && r[3] === 300 && (await page.evaluate(() => !document.getElementById('fr').getAttribute('style'))), { s, r });
  // expand button
  await page.mouse.move(300, 240); await sleep(500);
  const btn = await fr.evaluate(() => { const b = document.getElementById('xvk-btn'); if (!b) return null; const q = b.getBoundingClientRect(); return { d: getComputedStyle(b).display, x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
  check('expand button shows on the iframe video', btn && btn.d !== 'none', btn);
  if (btn && btn.d !== 'none') {
    const o = await page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return [r.left, r.top]; });
    await page.mouse.click(o[0] + btn.x, o[1] + btn.y); await sleep(800);
    s = await iv(); r = await ifr();
    check('clicking the button expands it', s.win && r[2] === 1200 && r[3] === 800, { s, r });
    await page.keyboard.press('Escape'); await sleep(600);
    check('Escape leaves again', !(await iv()).win && (await ifr())[2] === 480);
  }
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
