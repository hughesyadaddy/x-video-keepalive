const fs = require('fs'); const path = require('path'); const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.8127.108 Safari/537.36';
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  const rc = path.join(__dirname, 'reddit-cookies.json');
  for (const c of JSON.parse(fs.readFileSync(rc, 'utf8'))) await browser.setCookie(c).catch(() => {});
  await page.setUserAgent(UA); await page.setExtraHTTPHeaders({ 'accept-language': 'en-US,en;q=0.9' });
  await page.goto(process.argv[2] || 'https://www.reddit.com/r/adorableporn/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await sleep(9000);
  for (let i = 0; i < 3; i++) { await page.evaluate(() => window.scrollBy(0, 900)); await sleep(2000); }
  const info = await page.evaluate(() => {
    const posts = [...document.querySelectorAll('shreddit-post')];
    return posts.slice(0, 12).map((p) => {
      const ifr = [...p.querySelectorAll('iframe')].map((f) => f.src.slice(0, 70));
      const vid = [...p.querySelectorAll('video')].map((v) => ({ src: (v.currentSrc || v.src || '').slice(0, 60), paused: v.paused }));
      const media = p.querySelector('shreddit-player, shreddit-embed, [slot=post-media-container]');
      return { domain: p.getAttribute('domain'), href: (p.getAttribute('content-href') || '').slice(0, 70), ifr, vid, media: media ? media.tagName.toLowerCase() + ':' + [...media.attributes].map(a => a.name).join(',') : null, mediaInner: media ? media.innerHTML.slice(0, 200) : null };
    });
  });
  console.log(JSON.stringify(info, null, 1).slice(0, 4000));
  await browser.close();
})();
