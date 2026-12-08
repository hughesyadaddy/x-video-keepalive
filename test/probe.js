// Usage: node probe.js <url> [seconds]  -- headless, muted; lists every video in every frame
const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto(process.argv[2], { waitUntil: 'domcontentloaded', timeout: 45000 }).catch((e) => console.log('goto', e.message));
  await sleep((Number(process.argv[3]) || 8) * 1000);
  for (const f of page.frames()) {
    const info = await f.evaluate(() => {
      const seen = [];
      const walk = (root) => { root.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); root.querySelectorAll('video').forEach((v) => { const r = v.getBoundingClientRect(); seen.push({ paused: v.paused, rs: v.readyState, w: Math.round(r.width), h: Math.round(r.height), src: (v.currentSrc || v.src || '').slice(0, 60), ctl: v.controls }); }); };
      walk(document);
      return { ext: !!window.__xVideoKeepalive, n: seen.length, videos: seen.slice(0, 6), log: (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-8) };
    }).catch((e) => ({ err: e.message }));
    console.log(f.url().slice(0, 90), JSON.stringify(info));
  }
  await browser.close(); process.exit(0);
})();
