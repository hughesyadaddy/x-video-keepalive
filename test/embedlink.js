// F reaches an embedded player (a RedGifs iframe in a Reddit post) even when the feed lays its
// own link over the iframe, and the frame grows over the page while windowed.
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
let fails = 0;
const check = (name, ok, info) => { if (!ok) fails++; console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info))); };

(async () => {
  const { srv, url } = await h.serve();
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  const frame = page.frames.bind(page);
  await page.evaluateOnNewDocument(src);
  await page.goto(url + 'embedlink.html');
  await sleep(1500);
  // the child frame is same-document-served, but the parent only knows it through postMessage
  await page.evaluate(() => { const f = document.querySelector('iframe'); f.contentWindow.__xVideoKeepalive || null; });
  await page.mouse.move(340, 200);
  await sleep(300);
  await page.keyboard.press('f');
  await sleep(1200);
  const st = await page.evaluate(() => {
    const f = document.querySelector('iframe');
    const r = f.getBoundingClientRect();
    return { iframe: [r.left, r.top, r.width, r.height].map(Math.round), vp: [innerWidth, innerHeight], grown: document.documentElement.hasAttribute('data-xvk-windowed') };
  });
  check('F over an iframe covered by a link grows the frame over the page', st.grown && st.iframe[2] === st.vp[0] && st.iframe[3] === st.vp[1], st);
  await browser.close();
  srv.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})();
