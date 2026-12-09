// Several RedGifs-style embeds on one feed, one playing: F on the hovered embed must expand it and keep it playing,
// while the others stop. Usage: node embedkey.js [chrome path]
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
const COVER = (id) => {
  const r = document.getElementById(id).getBoundingClientRect();
  const a = document.createElement('a'); a.href = '#'; a.id = 'cover-' + id;
  a.style.cssText = 'position:absolute;display:block;z-index:5;left:' + (r.left + scrollX) + 'px;top:' + (r.top + scrollY) + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  document.body.style.position = 'relative'; document.body.appendChild(a);
};
(async () => {
  const { url } = await h.serve(); const other = url.replace('localhost', '127.0.0.1');
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embed2.html');
  await page.evaluate((u) => { for (const id of ['a', 'b']) document.getElementById(id).src = u + 'frame.html?' + id; }, other);
  await sleep(2500);
  const fr = {}; for (const id of ['a', 'b']) { fr[id] = page.frames().find((f) => f.url().endsWith('frame.html?' + id)); await fr[id].evaluate(src); }
  await page.evaluate(COVER, 'a'); await page.evaluate(COVER, 'b'); await sleep(800);
  const st = (id) => fr[id].evaluate(() => { const v = document.getElementById('iv'); return { paused: v.paused, muted: v.muted, win: document.documentElement.hasAttribute('data-xvk-windowed'), t: Math.round(v.currentTime * 10) / 10 }; });
  // Park the pointer on A, the way you would before pressing F.
  const box = await page.evaluate(() => { const r = document.getElementById('a').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
  await page.mouse.move(box.x - 20, box.y - 10); await sleep(300); await page.mouse.move(box.x, box.y); await sleep(1500);
  await page.keyboard.press('f'); await sleep(2500);
  let a = await st('a'), b = await st('b');
  check('F expands the hovered embed', a.win, a);
  check('F leaves it playing', !a.paused, a);
  check('F unmutes it', !a.muted, a);
  const t1 = a.t; await sleep(900); a = await st('a');
  check('it keeps playing after the expand', a.t > t1, a);
  check('the other embed is paused', b.paused, b);
  // The site pauses it a moment later (Reddit rebuilds the card as you scroll): F must win.
  setTimeout(() => fr.a.evaluate(() => document.getElementById('iv').pause()).catch(() => {}), 600);
  await sleep(2000); a = await st('a');
  check('a pause right after the expand is undone', !a.paused, a);
  await page.keyboard.press('Escape'); await sleep(1200); a = await st('a');
  check('Escape leaves it playing', !a.win && !a.paused, a);
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); process.exit(fails ? 1 : 0);
})();
