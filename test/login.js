// One-time: opens a visible Chrome on the test profile at X's login page and waits until
// the auth_token cookie exists, then closes. Everything else runs headless on that profile.
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch({ headful: true, args: ['--window-size=1100,900'] });
  const page = (await browser.pages())[0] || (await browser.newPage());
  await page.goto('https://x.com/login');
  for (let i = 0; i < 1800; i++) {
    const cookies = await browser.cookies();
    if (cookies.some((c) => c.name === 'auth_token' && c.domain.includes('x.com'))) {
      await sleep(3000);
      console.log('logged in');
      await browser.close();
      return;
    }
    await sleep(1000);
  }
  console.log('timed out'); await browser.close(); process.exit(1);
})();
