// Real RedGifs embed in a real Reddit post: does it have sound when you play it, after F, and after M? (live network)
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + ' ' + JSON.stringify(i)); };
(async () => {
  const browser = await h.launch({ args: ['--autoplay-policy=document-user-activation-required'] });
  const page = await browser.newPage();
  for (const c of JSON.parse(fs.readFileSync(path.join(__dirname, 'reddit-cookies.json'), 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36');
  const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.goto(process.env.POST || 'https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 }); await sleep(9000);
  const card = await page.evaluate(() => {
    const p = [...document.querySelectorAll('shreddit-post')].filter((x) => /redgifs/.test(x.getAttribute('domain') || ''))[0];
    if (!p) return null; p.scrollIntoView({ block: 'center' });
    const b = p.querySelector('[slot=post-media-container]').getBoundingClientRect();
    return { x: Math.round(b.left + b.width / 2), y: Math.round(b.top + b.height / 2) };
  });
  if (!card) { console.log('no redgifs post'); await browser.close(); process.exit(2); }
  let fr; for (let i = 0; i < 20 && !fr; i++) { await sleep(1000); for (const f of page.frames()) if (f.url().includes('redgifs') && await f.evaluate(() => !!document.querySelector('video')).catch(() => false)) { fr = f; break; } }
  if (!fr) { console.log('no frame'); await browser.close(); process.exit(2); }
  const st = () => fr.evaluate(() => { const v = document.querySelector('video'); return { p: !v.paused, muted: v.muted, vol: v.volume }; });
  const logs = () => fr.evaluate(() => (window.__xvkLog || []).filter((e) => /muted|hold|enter|key/.test(e.e)).slice(-8).map((e) => e.e + (e.how ? ':' + e.how : '')));
  await page.mouse.move(card.x - 40, card.y - 60); await page.mouse.move(card.x, card.y, { steps: 6 }); await sleep(1200);
  // 1. Click the embed's own player: plays, and with sound (a click inside the frame is all Chrome needs).
  await page.mouse.click(card.x, card.y); await sleep(2500);
  let s = await st(); check('clicking the embed plays it with sound', s.p && !s.muted && s.vol > 0, s);
  await page.mouse.click(card.x, card.y); await sleep(1200);
  // 2. F over it (it is paused now): expands, plays, with sound.
  await page.keyboard.press('f'); await sleep(2500);
  s = await st(); check('F on it plays with sound', s.p && !s.muted, { s, log: await logs() });
  // 3. M mutes, M again gives the sound back.
  await page.keyboard.press('m'); await sleep(800); s = await st();
  check('M mutes it', s.muted || s.vol === 0, s);
  await page.keyboard.press('m'); await sleep(800); s = await st();
  check('M again restores the sound', !s.muted && s.vol > 0, s);
  await page.keyboard.press('Escape'); await sleep(1500);
  await browser.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
