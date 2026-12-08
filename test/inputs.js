// F must act only on the video under the pointer, and typing in fields (incl. inside shadow roots,
// like Reddit's login modal) must never be swallowed. Usage: node inputs.js [chrome path]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/usr/bin/chromium';
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };
(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'], defaultViewport: { width: 1400, height: 900 } });
  const page = await browser.newPage();
  await page.evaluateOnNewDocument(src);
  await page.goto(url + 'inputs.html');
  await sleep(1000);
  const on = () => page.evaluate(() => document.documentElement.hasAttribute('data-xvk-windowed'));
  const val = (sel) => page.evaluate((s) => { const el = s === '#shadow' ? document.querySelector('#host').shadowRoot.querySelector('input') : document.querySelector(s); return el.value !== undefined && el.tagName !== 'DIV' ? el.value : el.textContent; }, sel);
  const typeIn = async (sel, clickAt) => { await page.mouse.click(clickAt.x, clickAt.y); await page.keyboard.type('fkm 1'); await sleep(200); };

  // 1. pointer on the video -> F enters; pointer elsewhere -> nothing
  await page.mouse.move(300, 150);
  await page.keyboard.press('f'); await sleep(500);
  check('F over video enters windowed', await on());
  await page.keyboard.press('f'); await sleep(500);
  check('F leaves', !(await on()));
  await page.mouse.move(1300, 800);
  await page.keyboard.press('f'); await sleep(400);
  check('F with pointer away from the video does nothing', !(await on()));
  await page.mouse.move(900, 300); // over the modal, not the video
  await page.keyboard.press('f'); await sleep(400);
  check('F with pointer on the modal does nothing', !(await on()));

  // 2. typing in fields, with the video "playing" and the pointer over it
  await page.evaluate(() => document.getElementById('a').play());
  const rect = async (sel) => page.evaluate((s) => { const el = s === '#shadow' ? document.querySelector('#host').shadowRoot.querySelector('input') : document.querySelector(s); const r = el.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel);
  for (const sel of ['#plain', '#shadow', '#ce']) {
    await page.evaluate(() => { document.querySelector('#plain').value = ''; document.querySelector('#host').shadowRoot.querySelector('input').value = ''; document.querySelector('#ce').textContent = ''; });
    await typeIn(sel, await rect(sel));
    const v = await val(sel);
    check('typing "fkm 1" in ' + sel + ' reaches the field', v === 'fkm 1' && !(await on()), { v });
  }
  // pointer over the video while typing in a field elsewhere
  await page.mouse.click((await rect('#shadow')).x, (await rect('#shadow')).y);
  await page.mouse.move(300, 150);
  await page.evaluate(() => { document.querySelector('#host').shadowRoot.querySelector('input').value = ''; });
  await page.keyboard.type('fk m');
  await sleep(200);
  const v2 = await val('#shadow');
  const paused = await page.evaluate(() => document.getElementById('a').paused);
  check('typing with the pointer over the video still goes to the focused field', v2 === 'fk m' && !(await on()) && !paused, { v2, paused });

  await browser.close(); srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
