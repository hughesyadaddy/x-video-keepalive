// F over a video in a declarative (server-rendered) shadow root, which never calls attachShadow.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { serve, launch } = require('./harness');
  const { srv, url } = await serve();
  const browser = await launch();
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto(url + 'dsd.html', { waitUntil: 'load' }); await sleep(1500);
  await page.evaluate(() => document.getElementById('host').shadowRoot.getElementById('v').play());
  await sleep(800);
  await page.mouse.move(10, 10); await page.mouse.move(300, 350, { steps: 5 }); await sleep(300);
  await page.keyboard.press('f'); await sleep(900);
  const r = await page.evaluate(() => { const b = document.getElementById('xvk-windowed'); const v = b && b.querySelector('video'); return v ? { w: Math.round(v.getBoundingClientRect().width), h: Math.round(v.getBoundingClientRect().height) } : null; });
  console.log('declarative shadow F ->', JSON.stringify(r), r && r.w >= 1390 ? 'PASS' : 'FAIL');
  await page.keyboard.press('Escape'); await sleep(500);
  const back = await page.evaluate(() => !document.getElementById('xvk-windowed') && document.getElementById('host').shadowRoot.getElementById('v').getBoundingClientRect().width);
  console.log('Escape restores ->', back, back === 640 ? 'PASS' : 'FAIL');
  await browser.close(); srv.close(); process.exit(0);
})();
