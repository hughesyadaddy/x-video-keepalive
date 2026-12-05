const h = require('../harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const box = (page, id) => page.$eval('#' + id, (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 3 }; });
(async () => {
  const { srv, url } = await h.serve();
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.goto(url);
  await sleep(1500);
  const out = {};
  out.loaded = await page.evaluate(() => ({ xvk: !!window.__xVideoKeepalive, wffvButtons: document.querySelectorAll('.wffv-windowedFullscreenButton').length }));

  // 1. autoplay-ish (script) starts: b then a -> a's start pauses b (neither owned)
  await page.evaluate(() => document.querySelector('#b').play());
  await sleep(300);
  await page.evaluate(() => document.querySelector('#a').play());
  await sleep(300);
  out.t1_script_a_pauses_b = await h.state(page);

  // 2. user starts c with Space (trusted key, cursor over c) -> a paused, c owned
  let n = await h.logLen(page);
  let p = await box(page, 'c');
  await page.mouse.move(p.x, p.y);
  await page.keyboard.press('Space');
  await sleep(300);
  out.t2_space_c = { state: await h.state(page), log: await h.logs(page, n) };

  // 3. script-start b while c is owned -> c must survive, b plays too
  await sleep(1500); // past the 1.5s input window so b's start counts as autoplay
  await page.evaluate(() => document.querySelector('#b').play());
  await sleep(300);
  out.t3_autoplay_b_keeps_c = await h.state(page);

  // 4. F over a (paused, muted): expands a, unmutes, plays, pauses b and c
  n = await h.logLen(page);
  p = await box(page, 'a');
  await page.mouse.move(p.x, p.y);
  await sleep(100);
  await page.keyboard.press('f');
  await sleep(600);
  out.t4_f_over_a = { state: await h.state(page), html: await page.evaluate(() => document.documentElement.hasAttribute('data-wffv-windowed-fullscreen')), log: await h.logs(page, n) };

  // 5. F again while windowed -> leaves
  await page.keyboard.press('f');
  await sleep(600);
  out.t5_f_leaves = { state: await h.state(page), html: await page.evaluate(() => document.documentElement.hasAttribute('data-wffv-windowed-fullscreen')) };

  // 6. F with cursor over no video -> nothing
  n = await h.logLen(page);
  await page.mouse.move(1300, 880);
  await page.keyboard.press('f');
  await sleep(300);
  out.t6_f_nowhere = { log: await h.logs(page, n), html: await page.evaluate(() => document.documentElement.hasAttribute('data-wffv-windowed-fullscreen')) };

  console.log(JSON.stringify(out, null, 1));
  await browser.close(); srv.close();
})().catch((e) => { console.error(e); process.exit(1); });
