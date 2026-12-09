// Real RedGifs embed, live network: no autoplay on load, the first click plays, the second pauses and it stays paused.
// Not in runall.sh (needs the internet). Usage: node real-redgifs-click.js <gifId> [chrome path]
// Get a gif id from api.redgifs.com/v2/gifs/search with a temporary token. Window focus must be emulated:
// on an unfocused headless page Chrome itself undoes every play(), with or without the extension, which
// looks exactly like a broken first click.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve();
  const exe = process.argv[3] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled',{enabled:true}); await page.bringToFront();
  await page.goto(url + 'embed.html');
  await page.evaluate((u) => { const f = document.getElementById('fr'); f.style.cssText = 'width:640px;height:360px;border:0'; f.src = u; }, 'https://www.redgifs.com/ifr/' + process.argv[2]);
  await sleep(6000);
  const fr = page.frames().find((f) => f.url().includes('redgifs'));
  await sleep(800);
  const st = () => fr.evaluate(() => { const v = document.querySelector('video'); return v && { paused: v.paused, t: +v.currentTime.toFixed(1) }; });
  await page.evaluate(() => scrollTo(0, 0));
  const box = await page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  let s = await st(); console.log('load', JSON.stringify(s));
  check('no autoplay on load', s && s.paused, s);
  await page.mouse.move(box.x, box.y); await sleep(300);
  await page.mouse.click(box.x, box.y); await sleep(1800); s = await st(); console.log('click1', JSON.stringify(s));
  check('first click plays', s && !s.paused, s);
  await sleep(3000); await page.mouse.click(box.x, box.y); await sleep(1500); s = await st(); console.log('click2', JSON.stringify(s));
  check('second click pauses', s && s.paused, s);
  await sleep(3000); s = await st(); check('and it stays paused', s && s.paused, s);
    await browser.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
