// Real Reddit post with a RedGifs embed, no click inside it: hover + Space plays it, scrolling it away pauses it.
// Usage: node reddit-embed.js [chrome path]. Needs test/reddit-cookies.json and the internet.
const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + JSON.stringify(i)); };
(async () => {
  const browser = await h.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const page = await browser.newPage();
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'reddit-cookies.json'), 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent(UA); await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.goto('https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(9000);
  const card = await page.evaluate(() => {
    const p = [...document.querySelectorAll('shreddit-post')].filter((x) => /redgifs/.test(x.getAttribute('domain') || ''))[0];
    if (!p) return null;
    p.scrollIntoView({ block: 'center' });
    const b = p.querySelector('[slot=post-media-container]').getBoundingClientRect();
    return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
  });
  if (!card) { console.log('no redgifs post on the page'); await browser.close(); process.exit(2); }
  let fr;
  for (let i = 0; i < 20 && !fr; i++) { await sleep(1000); for (const f of page.frames()) if (f.url().includes('redgifs') && await f.evaluate(() => !!document.querySelector('video')).catch(() => false)) { fr = f; break; } }
  if (!fr) { console.log('no redgifs video frame'); await browser.close(); process.exit(2); }
  const st = () => fr.evaluate(() => { const v = document.querySelector('video'); return { playing: !v.paused, muted: v.muted, rs: v.readyState }; });
  await page.mouse.move(card.x - 40, card.y - 60); await page.mouse.move(card.x, card.y, { steps: 6 }); await sleep(1200);
  await page.keyboard.press('Space'); await sleep(2000);
  let s = await st(); check('Space over the embed plays it with no click inside it', s.playing, s);
  await page.mouse.move(5, 5, { steps: 4 }); await page.mouse.wheel({ deltaY: 900 }); await sleep(2500);
  s = await st(); check('scrolling it away pauses it', !s.playing, s);
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
