const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const H = require('./harness');
  const browser = await H.launch();
  const { srv, url } = await H.serve();
  for (const which of ['plain', 'dialog']) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1400, height: 900 });
    await page.goto(url + 'redtop.html', { waitUntil: 'load' }); await sleep(1000);
    await page.evaluate((w) => { if (w === 'dialog') document.getElementById('dlg').showModal(); const h = document.getElementById(w === 'dialog' ? 'host2' : 'host'); const v = h.shadowRoot.querySelector('video'); v.setAttribute('data-p', '1'); v.play().catch(() => {}); }, which);
    await sleep(800);
    const sp = await page.evaluate(() => { const walk = (r) => { for (const e of r.querySelectorAll('*')) { if (e.tagName === 'VIDEO' && e.dataset.p) return e; if (e.shadowRoot) { const f = walk(e.shadowRoot); if (f) return f; } } }; const v = walk(document); const r = v.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    await page.mouse.move(sp.x - 20, sp.y - 10); await page.mouse.move(sp.x, sp.y); await sleep(700);
    const q = () => page.evaluate(() => { const box = document.getElementById('xvk-windowed'); const btn = document.getElementById('xvk-btn'); const pts = [[5, 5], [1395, 5], [5, 895], [1395, 895], [700, 450]]; return { box: !!box, boxRect: box && (() => { const r = box.getBoundingClientRect(); return [r.width, r.height]; })(), boxParent: box && box.parentElement.tagName, btn: btn ? { parent: btn.parentElement.tagName, display: btn.style.display, open: btn.matches(':popover-open') } : null, tops: pts.map(([x, y]) => { const e = document.elementsFromPoint(x, y)[0]; return e && (e.tagName.toLowerCase() + (e.id ? '#' + e.id : '')); }), htmlAttr: document.documentElement.hasAttribute('data-xvk-windowed'), bodyPopoverLeft: document.querySelectorAll('[popover]').length }; });
    await page.keyboard.press('f'); await sleep(1300);
    console.log(which, 'F ->', JSON.stringify(await q()));
    await page.keyboard.press('f'); await sleep(1000);
    console.log(which, 'F again ->', JSON.stringify(await q()));
    await page.keyboard.press('f'); await sleep(1000);
    await page.keyboard.press('Escape'); await sleep(1000);
    console.log(which, 'F, Esc ->', JSON.stringify(await q()));
    await page.close();
  }
  await browser.close(); srv.close();
})();
