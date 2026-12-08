// YouTube: scrolling, carousels and pointer moves never pause a video (Alex's rule), tested
// on a real https://www.youtube.com origin served by request interception, with a plain site
// as the control that still pauses on scroll.
// Usage: node youtube.js ["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"]
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const src = fs.readFileSync(path.resolve(__dirname, '../content.js'), 'utf8');
const clip = fs.readFileSync(path.resolve(__dirname, 'clip.mp4'));
const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MARK = "const onYouTube = ";
if (!src.includes(MARK)) {
  console.log('FAIL the onYouTube line moved; update youtube.js before trusting a pass');
  process.exit(1);
}

let fails = 0;
const check = (name, ok, info) => {
  if (!ok) fails++;
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(info)));
};

const PAGE = `<!doctype html><meta charset="utf-8"><title>yt</title>
<style>body{margin:0;font:16px sans-serif}video{display:block;width:640px;height:360px;background:#000}#pad{height:2400px}</style>
<video id="a" src="/clip.mp4" muted playsinline autoplay></video>
<div id="pad"></div>`;

const playing = (page, id) => page.evaluate((i) => { const v = document.getElementById(i); return v.isConnected && !v.paused && !v.ended; }, id);
const offscreenPauses = (page) => page.evaluate(() => (window.__xvkLog || []).filter((e) => e.e === 'offscreen'));

(async () => {
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--mute-audio', '--autoplay-policy=no-user-gesture-required'],
    defaultViewport: { width: 1400, height: 900 },
  });
  const page = await browser.newPage();
  await page.setRequestInterception(true);
  page.on('request', (req) => {
    const u = req.url();
    if (u === 'https://www.youtube.com/yt-global-test') {
      return req.respond({ status: 200, contentType: 'text/html', body: PAGE });
    }
    if (u === 'https://www.youtube.com/clip.mp4') {
      return req.respond({ status: 200, contentType: 'video/mp4', body: clip });
    }
    return req.abort();
  });
  await page.evaluateOnNewDocument(src);
  await page.goto('https://www.youtube.com/yt-global-test');
  await sleep(1500);
  const host = await page.evaluate(() => location.hostname);
  check('on the real youtube.com host', host === 'www.youtube.com', host);
  check('loaded', await page.evaluate(() => !!window.__xVideoKeepalive));
  check('the video autoplays', await playing(page, 'a'), await page.evaluate(() => { const v = document.getElementById('a'); return { paused: v.paused, rs: v.readyState }; }));

  // Scroll it right out of the viewport, twice, with the pointer resting on it.
  await page.mouse.move(320, 180);
  await page.mouse.wheel({ deltaY: 900 });
  await sleep(800);
  const afterScroll = await playing(page, 'a');
  await page.mouse.wheel({ deltaY: 900 });
  await sleep(800);
  const afterMore = await playing(page, 'a');
  const log = await offscreenPauses(page);
  check('scrolling it off screen never pauses it', afterScroll && afterMore && log.length === 0, { afterScroll, afterMore, log });

  // Coming back and scrolling again still leaves it alone.
  await page.mouse.wheel({ deltaY: -1800 });
  await sleep(600);
  await page.mouse.wheel({ deltaY: 400 });
  await sleep(600);
  check('scrolling back and forth never pauses it', await playing(page, 'a'), await offscreenPauses(page));

  // Windowed fullscreen still works on YouTube (back at the top, pointer on the video).
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(400);
  await page.mouse.move(320, 180);
  await sleep(200);
  await page.keyboard.press('f');
  await sleep(600);
  const w = await page.evaluate(() => { const b = document.getElementById('xvk-windowed'); return { on: !!b, rect: b && [b.getBoundingClientRect().width, b.getBoundingClientRect().height], vp: [innerWidth, innerHeight] }; });
  check('F still gives windowed fullscreen on YouTube', w.on && w.rect[0] === w.vp[0] && w.rect[1] === w.vp[1], w);
  await page.keyboard.press('Escape');
  await sleep(400);

  // Control: the same page and the same scroll on a plain site DOES pause (so the test above
  // is proving the YouTube rule, not a broken scroll check).
  const { srv, url } = await h.serve();
  const page2 = await browser.newPage();
  await page2.evaluateOnNewDocument(src);
  await page2.goto(url + 'ytctl.html');
  await sleep(1200);
  await page2.evaluate(() => document.getElementById('a').play().catch(() => {}));
  await sleep(400);
  await page2.mouse.move(1300, 860);
  await page2.mouse.wheel({ deltaY: 700 });
  await sleep(800);
  check('control: the same scroll on a normal site pauses', !(await playing(page2, 'a')), await page2.evaluate(() => window.__xvkLog.slice(-4)));
  srv.close();

  await browser.close();
  console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
  process.exit(fails ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
