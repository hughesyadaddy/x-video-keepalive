// RedGifs-style embed: F unmutes on expand, M toggles mute, both with the pointer over the iframe and with
// keyboard focus left on the top page, including a site that re-mutes the player right after expand.
// Usage: node embedmute.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed.html'); await sleep(1500);
  const fr = page.frames().find((f) => f.url().endsWith('frame.html'));
  const aud = () => fr.evaluate(() => { const v = document.getElementById('iv'); return { muted: v.muted, vol: Math.round(v.volume * 100) / 100, win: document.documentElement.hasAttribute('data-xvk-windowed') }; });
  const heard = (s) => !s.muted && s.vol > 0;
  const topFocus = () => page.evaluate(() => { document.body.tabIndex = -1; document.body.focus(); });
  let s = await aud(); check('starts muted like an autoplay embed', !heard(s), s);

  // 1. pointer over the iframe, focus on the top page: M unmutes, M mutes.
  await topFocus(); await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('m'); await sleep(300); s = await aud();
  check('M over an iframe video unmutes it', heard(s), s);
  await page.keyboard.press('m'); await sleep(500); s = await aud();
  check('second M mutes it again', !heard(s), s);

  // 2. F expands and unmutes, even when the embed re-mutes the player right after.
  await fr.evaluate(() => { const v = document.getElementById('iv'); v.muted = true; });
  await topFocus(); await page.mouse.move(280, 230); await sleep(300);
  await page.keyboard.press('f');
  setTimeout(() => fr.evaluate(() => { document.getElementById('iv').muted = true; }).catch(() => {}), 400);
  await sleep(1000); s = await aud();
  check('F over an iframe video expands it', s.win, s);
  check('F unmutes the embed and survives its re-mute', heard(s), s);

  // 3. expanded, focus still on the top page: M toggles the embed's mute, Esc leaves.
  await topFocus(); await sleep(1400);
  await page.keyboard.press('m'); await sleep(500); s = await aud();
  check('M while expanded (focus on the page) mutes the embed', !heard(s), s);
  await page.keyboard.press('m'); await sleep(500); s = await aud();
  check('M again unmutes it', heard(s), s);
  await page.keyboard.press('Escape'); await sleep(700); s = await aud();
  check('Escape leaves', !s.win, s);

  // 4. keyboard focus inside the iframe.
  await fr.evaluate(() => { const v = document.getElementById('iv'); v.muted = true; });
  await page.mouse.move(280, 230); await sleep(200);
  await page.mouse.click(280, 230); await sleep(300);
  await page.keyboard.press('m'); await sleep(400); s = await aud();
  check('M with focus inside the iframe unmutes', heard(s), s);

  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
