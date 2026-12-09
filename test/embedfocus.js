// Pointer enters an embed: keyboard focus moves into it (so keys reach it as real input in its own frame), and leaves
// again with the pointer. A text box on the page keeps its focus.
const puppeteer = require('puppeteer-core'); const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0; const check = (n, ok, i) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : ' ' + JSON.stringify(i))); };
(async () => {
  const { srv, url } = await h.serve(); const other = url.replace('localhost', '127.0.0.1');
  const browser = await puppeteer.launch({ executablePath: exe, headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio', '--autoplay-policy=document-user-activation-required'], defaultViewport: { width: 1200, height: 800 } });
  const page = await browser.newPage(); await page.evaluateOnNewDocument(src);
  const cdp = await page.createCDPSession(); await cdp.send('Emulation.setFocusEmulationEnabled', { enabled: true });
  await page.goto(url + 'embed.html'); await sleep(800);
  await page.evaluate((u) => { document.getElementById('fr').src = u + 'frame.html?id='; const i = document.createElement('input'); i.id = 'tb'; i.style.cssText = 'position:fixed;right:0;top:0'; document.body.appendChild(i); }, other);
  let fr; for (let i = 0; i < 20 && !fr; i++) { await sleep(400); fr = page.frames().find((f) => f.url().endsWith('frame.html?id=')); }
  await fr.evaluate(src); await sleep(800);
  const active = () => page.evaluate(() => document.activeElement.id || document.activeElement.tagName);
  const box = await page.evaluate(() => { const r = document.getElementById('fr').getBoundingClientRect(); return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; });
  await page.mouse.move(box.x - 30, box.y - 20); await sleep(200); await page.mouse.move(box.x, box.y, { steps: 5 }); await sleep(600);
  check('the embed gets keyboard focus when the pointer enters it', (await active()) === 'fr', await active());
  await page.evaluate(() => addEventListener('message', (e) => { if (e.data && e.data.xvk === 'ptr') (window.__p = window.__p || []).push(e.data.on); }));
  await page.mouse.move(5, 300, { steps: 5 }); await sleep(600); console.log('ptr msgs', await page.evaluate(() => window.__p));
  check('focus goes back to the page when the pointer leaves', (await active()) !== 'fr', await active());
  await page.focus('#tb'); await page.mouse.move(box.x - 30, box.y - 20); await page.mouse.move(box.x, box.y, { steps: 5 }); await sleep(600);
  check('a text box keeps its focus', (await active()) === 'tb', await active());
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
