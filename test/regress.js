// Regression probes found by diffing 1.7.7 against main. Each prints PASS/FAIL.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
require('child_process').execFileSync('node', [path.resolve(__dirname, '../scripts/build.mjs'), '--force-x', '--out', path.resolve(__dirname, '.build')]);
let srcX = fs.readFileSync(path.resolve(__dirname, '.build/content.js'), 'utf8');
let src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
if (process.env.OLD) { srcX = src = fs.readFileSync(process.env.OLD, 'utf8'); }
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
const HTML = (body) => `<!doctype html><body style="margin:0;background:#222">${body}`;
(async () => {
  const { srv, url } = await h.serve();
  fs.writeFileSync(path.join(__dirname, 'regress.html'), HTML(`<div style="height:300px"></div>
<video id="a" src="clip.mp4" muted loop controls style="display:block;width:480px;height:270px"></video>
<video id="b" src="clip.mp4" muted loop controls style="display:block;width:480px;height:270px"></video>
<div style="position:relative;width:480px;height:270px"><video id="hidden" src="clip.mp4" muted loop controls style="position:absolute;inset:0;width:480px;height:270px;visibility:hidden"></video><video id="seen" src="clip.mp4" muted loop controls style="position:absolute;inset:0;width:480px;height:270px"></video></div>
<video id="tall" src="clip.mp4" muted loop controls style="display:block;width:300px;height:1400px"></video>
<div style="height:1200px"></div>`));
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const open = async (code) => { const p = await browser.newPage(); await p.evaluateOnNewDocument(code); const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await p.bringToFront(); await p.goto(url + 'regress.html'); await sleep(900); return p; };
  const mid = (p, id) => p.$eval('#' + id, (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: Math.min(Math.max(r.top + 100, 10), innerHeight - 80) }; });
  const playing = (p, id) => p.$eval('#' + id, (v) => !v.paused);
  // 1. On X: you play A, X autoplays B a moment later; A must keep playing (old rule: autoplay never stops what you started).
  { const p = await open(srcX); await p.evaluate(() => scrollTo(0, 0));
    const a = await mid(p, 'a'); await p.mouse.move(a.x, a.y); await p.mouse.click(a.x, a.y); await sleep(200);
    await p.evaluate(() => document.getElementById('a').play()); await sleep(2200);
    await p.evaluate(() => document.getElementById('b').play()); await sleep(2500);
    check('X: your video keeps playing when another autoplays', await playing(p, 'a'), { a: await playing(p, 'a'), b: await playing(p, 'b') }); await p.close(); }
  // 2. Elsewhere: click a video that is 55% on screen and the play must stick (the off-screen rule is for scrolling and autoplay, not for your click).
  { const p = await open(src); await p.evaluate(() => scrollTo(0, 300 + 270 * 0.45 + 10)); await sleep(300);
    const r = await p.$eval('#a', (v) => { const q = v.getBoundingClientRect(); return { x: q.left + 200, y: Math.max(q.top + 60, 10), top: q.top }; });
    await p.mouse.move(r.x, r.y); await p.mouse.click(r.x, r.y); await sleep(250); await p.evaluate(() => document.getElementById('a').play()); await sleep(1800);
    check('click-to-play on a partly hidden video sticks', await playing(p, 'a'), { top: r.top }); await p.close(); }
  // 3. A tall video (taller than the window) can never be 80% visible: your play must still stick.
  { const p = await open(src); await p.evaluate(() => scrollTo(0, 700)); await sleep(300);
    const r = await mid(p, 'tall'); await p.mouse.move(r.x, r.y); await p.mouse.click(r.x, r.y); await sleep(250); await p.evaluate(() => document.getElementById('tall').play()); await sleep(1800);
    check('your play on a tall video sticks', await playing(p, 'tall'), {}); await p.close(); }
  // 4. The site starts playback a few seconds after your click (slow network): it must not be swallowed as autoplay.
  { const p = await open(src); await p.evaluate(() => scrollTo(0, 0)); const a = await mid(p, 'a'); await p.mouse.move(a.x, a.y); await p.mouse.click(a.x, a.y);
    await sleep(3500); await p.evaluate(() => document.getElementById('a').play()); await sleep(1200);
    check('play() 3.5s after your click is honoured', await playing(p, 'a'), {}); await p.close(); }
  // 5. A play from the media key / a button outside the video (no pointer on the video): the keyboard Space with focus on a button.
  { const p = await open(src); await p.evaluate(() => { scrollTo(0, 0); const b = document.createElement('button'); b.id = 'pb'; b.textContent = 'play'; b.style.cssText = 'position:fixed;right:10px;top:10px;width:80px;height:40px'; b.onclick = () => document.getElementById('a').play(); document.body.appendChild(b); });
    await p.mouse.click(1150, 30); await sleep(1200);
    check('a custom play button outside the video starts it', await playing(p, 'a'), {}); await p.close(); }
  // 6. A page with a hidden copy of the same clip earlier in the DOM: F must expand the one you can see.
  { const p = await open(src); await p.evaluate(() => document.getElementById('seen').scrollIntoView({ block: 'center' })); await sleep(400);
    const r = await p.$eval('#seen', (v) => { const q = v.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
    await p.mouse.move(r.x - 20, r.y - 20); await p.mouse.move(r.x, r.y, { steps: 4 }); await sleep(300);
    await p.keyboard.press('f'); await sleep(900);
    const which = await p.evaluate(() => { const b = document.getElementById('xvk-windowed'); const v = b && b.querySelector('video'); return v ? v.id : null; });
    check('F expands the visible video, not a hidden copy', which === 'seen', { which }); await p.close(); }
  // 7. Leaving an expanded iframe at the end of a short page: scroll must come back (collapse of the fixed iframe clamps scrollY).
  { fs.writeFileSync(path.join(__dirname, 'regress2.html'), HTML(`<div style="height:2000px">top</div><iframe id="fr" src="frame.html" style="display:block;width:640px;height:360px;border:0;margin:20px"></iframe><div style="height:60px"></div>`));
    const p = await browser.newPage(); await p.evaluateOnNewDocument(src); const c = await p.createCDPSession(); await c.send('Emulation.setFocusEmulationEnabled', { enabled: true }); await p.bringToFront();
    await p.goto(url + 'regress2.html'); await sleep(1200); await p.evaluate(() => scrollTo(0, 1e6)); await sleep(400);
    const y0 = await p.evaluate(() => scrollY); const r = await p.$eval('#fr', (f) => { const q = f.getBoundingClientRect(); return { x: q.left + q.width / 2, y: q.top + q.height / 2 }; });
    await p.mouse.move(r.x - 20, r.y - 20); await p.mouse.move(r.x, r.y, { steps: 4 }); await sleep(400); await p.keyboard.press('f'); await sleep(1200);
    const inWin = await p.evaluate(() => document.documentElement.hasAttribute('data-xvk-windowed')); await p.keyboard.press('f'); await sleep(1500);
    const y1 = await p.evaluate(() => scrollY);
    check('iframe expand/leave at page bottom keeps scroll', inWin && y1 === y0, { y0, y1, inWin }); await p.close(); }
  await browser.close(); srv.close(); console.log(fails ? fails + ' FAILED' : 'ALL PASSED'); process.exit(fails ? 1 : 0);
})();
