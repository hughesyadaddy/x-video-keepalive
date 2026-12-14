// Video-call hosts: content.js must not install (runtime guard; manifest also exclude_matches).
// Usage: node conference.js ["/path/to/chrome"]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const exe = process.argv[2] || process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};

const PAGE = '<!doctype html><meta charset="utf-8"><title>meet</title><video id="a" src="/clip.mp4" muted playsinline></video>';

(async () => {
  const clip = fs.readFileSync(path.resolve(__dirname, 'clip.mp4'));
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (u === 'https://meet.google.com/playframe-test') {
      return req.respond({ status: 200, contentType: 'text/html', body: PAGE });
    }
    if (u === 'https://meet.google.com/clip.mp4') {
      return req.respond({ status: 200, contentType: 'video/mp4', body: clip });
    }
    return req.abort();
  });
  await page.evaluateOnNewDocument(src);
  await page.goto('https://meet.google.com/playframe-test');
  await sleep(800);
  const host = await page.evaluate(() => location.hostname);
  check('on meet.google.com host', host === 'meet.google.com', host);
  check('loader present', await page.evaluate(() => !!window.__xVideoKeepalive));
  check('features inactive on meet (default off)', !(await page.evaluate(() => !!window.__xvkActive)));
  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });