const h = require('../harness');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const [URL, TAG] = process.argv.slice(2);
const dump = (page) => page.evaluate(() => {
  const cs = (e) => { const c = getComputedStyle(e); return { pos: c.position, overflow: c.overflow, transform: c.transform, w: c.width, h: c.height, top: c.top, left: c.left, z: c.zIndex, objectFit: c.objectFit }; };
  const v = document.querySelector('#wffv-windowedFullscreenContainer video') || document.querySelector('video');
  const cont = document.getElementById('wffv-windowedFullscreenContainer');
  const r = (e) => e && [...e.getBoundingClientRect().toJSON && Object.values(e.getBoundingClientRect().toJSON()).slice(0, 4)].map(Math.round);
  return {
    windowed: document.documentElement.hasAttribute('data-wffv-windowed-fullscreen'),
    vp: [innerWidth, innerHeight], doc: [document.documentElement.scrollWidth, document.documentElement.scrollHeight, document.documentElement.clientWidth, document.documentElement.clientHeight],
    html: cs(document.documentElement), body: cs(document.body),
    cont: cont && { rect: r(cont), style: cs(cont), children: [...cont.children].map((c) => c.tagName + '.' + c.className + ' ' + r(c)) },
    video: v && { rect: r(v), style: cs(v), controls: v.controls, vw: v.videoWidth, vh: v.videoHeight, parent: v.parentElement.id || v.parentElement.className },
    scrollers: [...document.querySelectorAll('*')].filter((e) => { const c = getComputedStyle(e); return /(auto|scroll)/.test(c.overflowY + c.overflowX) && (e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1) && e.getBoundingClientRect().width > 300; }).slice(0, 6).map((e) => e.tagName + '#' + e.id + '.' + String(e.className).slice(0, 30) + ' ' + r(e) + ' sh=' + e.scrollHeight + ' ch=' + e.clientHeight + ' sw=' + e.scrollWidth + ' cw=' + e.clientWidth),
    log: (window.__xvkLog || []).filter((e) => e.e !== 'blur').slice(-8),
  };
});
(async () => {
  const browser = await h.launch();
  const page = await browser.newPage();
  await page.setViewport({ width: 2304, height: 1144, deviceScaleFactor: 1 });
  await page.setUserAgent((await browser.userAgent()).replace('HeadlessChrome', 'Chrome'));
  await page.goto(URL, { waitUntil: 'networkidle2', timeout: 60000 }).catch(() => {});
  await page.waitForSelector('video', { timeout: 30000 });
  await sleep(1500);
  const p = await page.$eval('video', (v) => { const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(p.x, p.y);
  await sleep(200);
  await page.keyboard.press('f');
  await page.waitForFunction(() => { const v = document.querySelector('#wffv-windowedFullscreenContainer video'); return v && v.readyState >= 2; }, { timeout: 40000 }).catch(() => console.log('video never got data'));
  await sleep(1500);
  await page.mouse.move(p.x + 5, p.y + 5); // hover so controls show
  await sleep(500);
  await page.screenshot({ path: `${TAG}-windowed.png` });
  await page.evaluate(() => document.querySelector('#wffv-windowedFullscreenContainer video').scrollIntoView);
  const out = await dump(page);
  const cdp = await page.createCDPSession();
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true });
  const found = [];
  const walk = (n, inShadow) => {
    if (n.nodeName === 'VIDEO' && n.shadowRoots) n.shadowRoots.forEach((s) => walk(s, true));
    if (inShadow && n.nodeType === 1) found.push(n);
    (n.children || []).forEach((c) => walk(c, inShadow));
    (n.shadowRoots || []).forEach((s) => walk(s, inShadow));
  };
  walk(root, false);
  out.controls = [];
  for (const n of found.slice(0, 40)) {
    const attrs = {}; for (let i = 0; i < (n.attributes || []).length; i += 2) attrs[n.attributes[i]] = n.attributes[i + 1];
    let st = {};
    try {
      const { computedStyle } = await cdp.send('CSS.getComputedStyleForNode', { nodeId: n.nodeId });
      for (const p of computedStyle) if (['transform', 'overflow', 'overflow-x', 'overflow-y', 'width', 'height', 'display', 'direction', 'writing-mode', 'flex-direction'].includes(p.name)) st[p.name] = p.value;
    } catch (e) {}
    try { const { model } = await cdp.send('DOM.getBoxModel', { nodeId: n.nodeId }); st.box = [model.content[0], model.content[1], model.width, model.height].map(Math.round); } catch (e) {}
    if (st.display !== 'none') out.controls.push({ tag: n.nodeName, pseudo: attrs.pseudo || attrs.class || attrs.id, ...st });
  }
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
