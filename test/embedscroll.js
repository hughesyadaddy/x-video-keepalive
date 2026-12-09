// An embed you never clicked into: a key typed over it plays it (even when the browser wants a click first),
// and scrolling it off screen pauses it. The scroll happens in the parent, so the frame cannot see it itself.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=document-user-activation-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await page.bringToFront();
  await page.goto(url + 'embed.html'); await sleep(1500);
  const GIF = process.env.GIF;
  if (GIF) { await page.evaluate((u) => { const f = document.getElementById('fr'); f.style.cssText = 'width:640px;height:360px;border:0'; f.src = u; }, 'https://www.redgifs.com/ifr/' + GIF); await sleep(9000); }
  const findVideoFrame = async () => {
    for (let i = 0; i < 25; i++) {
      for (const f of page.frames()) {
        if (!f.url().includes('redgifs')) continue;
        const has = await f.evaluate(() => !!document.querySelector('video')).catch(() => false);
        if (has) return f;
      }
      await sleep(1000);
    }
    return undefined;
  };
  const fr = GIF ? await findVideoFrame() : page.frames().find((f) => f.url().endsWith('frame.html'));
  if (!fr) { console.log('FAIL no RedGifs video frame'); await browser.close(); srv.close(); process.exit(1); }
  const VSEL = GIF ? 'video' : '#iv';
  const st = () => fr.evaluate((VSEL) => { const v = document.querySelector(VSEL); return { playing: !v.paused }; }, VSEL);
  await fr.evaluate((VSEL) => { const v = document.querySelector(VSEL); v.pause(); }, VSEL);
  let s = await st(); check('not playing before any key', !s.playing, s);
  const box = await page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(box.x - 40, box.y - 40); await page.mouse.move(box.x, box.y, { steps: 5 }); await sleep(500);
  await page.keyboard.press('Space'); await sleep(1500);
  s = await st(); check('Space over the embed plays it with no click', s.playing, s);
  await page.evaluate(() => scrollTo(0, 900)); await sleep(1200);
  s = await st(); check('scrolling the embed away pauses it', !s.playing, s);
  await page.evaluate(() => scrollTo(0, 0)); await sleep(600);
  await fr.evaluate((VSEL) => { const v = document.querySelector(VSEL); v.pause(); }, VSEL);
  await page.mouse.move(box.x + 5, box.y + 5, { steps: 3 }); await sleep(400);
  await page.keyboard.press('f'); await sleep(1500);
  s = await fr.evaluate((VSEL) => ({ playing: !document.querySelector(VSEL).paused, win: document.documentElement.hasAttribute('data-xvk-windowed') }), VSEL);
  check('F over a paused embed expands it and plays it', s.win && s.playing, s);
  await browser.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
