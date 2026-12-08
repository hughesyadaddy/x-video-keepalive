// M must make a muted video audible (X autoplays muted and mutes with either muted=true or volume 0),
// and it must survive the site re-muting right after the key press.
// Usage: node mute.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
const state = (page) => page.evaluate(() => { const v = document.getElementById('v'); return { muted: v.muted, volume: Math.round(v.volume * 100) / 100 }; });
(async () => {
  const { url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'mute.html'); await sleep(900);
  const c = await page.$eval('#v', (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
  await page.mouse.move(c.x, c.y); await sleep(200);

  const start = await state(page);
  check('starts silent like X autoplay', start.muted || start.volume === 0, start);

  await page.keyboard.press('m'); await sleep(250);
  const on = await state(page);
  check('first M makes it audible', !on.muted && on.volume > 0, on);

  await page.keyboard.press('m'); await sleep(200);
  const off = await state(page);
  check('second M mutes it again', off.muted || off.volume === 0, off);

  await page.keyboard.press('m'); await sleep(200);
  const back = await state(page);
  check('third M restores the volume it had', !back.muted && back.volume === on.volume, { on, back });

  // A site that mutes with volume 0: unmuting must bring the volume back.
  await page.evaluate(() => { const v = document.getElementById('v'); v.muted = false; v.volume = 0; });
  await page.keyboard.press('m'); await sleep(250);
  const zero = await state(page);
  check('M restores volume when the site used volume 0', !zero.muted && zero.volume > 0, zero);

  // A site that re-mutes on volumechange must not win: the hold keeps it audible.
  await page.evaluate(() => { const v = document.getElementById('v'); window.__fight = true; v.addEventListener('volumechange', () => { if (window.__fight && !v.muted) setTimeout(() => { v.muted = true; }, 25); }); v.muted = true; });
  await sleep(150);
  await page.keyboard.press('m'); await sleep(300);
  const held = await state(page);
  check('survives a site that re-mutes after the key', !held.muted && held.volume > 0, held);

  // F then a site that re-mutes the remounted player 400 ms later: it must stay audible, then M toggles it.
  await page.evaluate(() => { window.__fight = false; const v = document.getElementById('v'); v.muted = true; });
  await sleep(450);
  await page.mouse.move(c.x, c.y); await sleep(100);
  await page.keyboard.press('f'); setTimeout(() => page.evaluate(() => { document.getElementById('v').muted = true; }).catch(() => {}), 400); await sleep(900);
  const fAud = await state(page);
  check('F leaves it audible even if the site re-mutes after the remount', !fAud.muted && fAud.volume > 0, fAud);
  await page.keyboard.press('m'); await sleep(250);
  const fOff = await state(page);
  check('M right after F mutes it', fOff.muted || fOff.volume === 0, fOff);
  await page.keyboard.press('m'); await sleep(250);
  const fOn = await state(page);
  check('M again unmutes it', !fOn.muted && fOn.volume > 0, fOn);
  await page.keyboard.press('m'); await sleep(1500);
  const fOff2 = await state(page);
  check('M mutes and stays muted past the hold', fOff2.muted || fOff2.volume === 0, fOff2);

  await browser.close();
  console.log(fails ? 'FAILED ' + fails : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
