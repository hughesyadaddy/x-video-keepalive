const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto('https://www.redgifs.com/browse', { waitUntil: 'domcontentloaded' }); await sleep(6000);
  console.log(await page.evaluate(() => [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).filter((x) => x && /watch|ifr|gif/.test(x)).slice(0, 5)));
  // click-to-play + F + button on the browse video
  const b = await (await page.$('video')).boundingBox();
  console.log('box', b);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 3); await sleep(500);
  console.log('btn', await page.evaluate(() => { const x = document.getElementById('xvk-btn'); return x && getComputedStyle(x).display; }));
  await page.keyboard.press('f'); await sleep(900);
  console.log('F', await page.evaluate(() => ({ win: document.documentElement.hasAttribute('data-xvk-windowed'), paused: document.querySelector('video').paused, log: window.__xvkLog.filter((e) => e.e !== 'blur').slice(-6) })));
  await browser.close(); process.exit(0);
})();
