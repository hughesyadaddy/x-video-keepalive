const h = require('./harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto('https://www.redgifs.com/browse', { waitUntil: 'domcontentloaded' }); await sleep(6000);
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href*="/watch/"]')].map((a) => a.href).slice(0, 3));
  console.log(links);
  const id = links[0] && links[0].split('/watch/')[1];
  for (const u of [links[0], 'https://www.redgifs.com/ifr/' + id]) {
    const p = await browser.newPage();
    await p.goto(u, { waitUntil: 'domcontentloaded' }).catch(() => {}); await sleep(6000);
    const r = await p.evaluate(() => { const v = document.querySelector('video'); const q = v && v.getBoundingClientRect(); return { ext: !!window.__xVideoKeepalive, v: !!v, paused: v && v.paused, rs: v && v.readyState, w: q && Math.round(q.width), h: q && Math.round(q.height), log: (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-6) }; });
    console.log(u, JSON.stringify(r));
    if (q = await p.$('video')) { const b = await q.boundingBox(); if (b) { await p.mouse.move(b.x + b.width / 2, b.y + b.height / 3); await sleep(300); await p.keyboard.press('f'); await sleep(800); console.log('F ->', await p.evaluate(() => ({ win: document.documentElement.hasAttribute('data-xvk-windowed'), paused: document.querySelector('video').paused, btn: !!document.getElementById('xvk-btn') && getComputedStyle(document.getElementById('xvk-btn')).display }))); } }
    await p.close();
  }
  await browser.close(); process.exit(0);
})();
