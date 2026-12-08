const puppeteer = require('puppeteer-core'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const { url } = await h.serve();
  const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: true, pipe: true, args: ['--no-sandbox', '--mute-audio'], defaultViewport: { width: 1400, height: 900 } });
  const page = await b.newPage(); await page.goto(url + 'scrollkeep.html'); await sleep(400);
  const pos = () => page.evaluate(() => Math.round(scrollY));
  const css = { 'plain': '', 'html+body overflow hidden': 'html,body{overflow:hidden!important}', 'body only hidden': 'body{overflow:hidden!important}', 'scrollbar-width none': 'html,body{scrollbar-width:none!important}', 'webkit-scrollbar none': 'html::-webkit-scrollbar{display:none!important}' };
  for (const [n, c] of Object.entries(css)) {
    await page.evaluate(() => scrollTo(0, 700)); await sleep(100);
    const a = await pos();
    await page.evaluate((c) => { let s = document.getElementById('t'); if (!s) { s = document.createElement('style'); s.id = 't'; document.head.appendChild(s); } s.textContent = c; }, c); await sleep(200);
    const m = await pos(); await page.evaluate(() => document.getElementById('t').textContent = ''); await sleep(200);
    console.log(n.padEnd(28), 'before', a, 'during', m, 'after', await pos());
  }
  await b.close(); process.exit(0);
})();
