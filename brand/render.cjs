// Renders the PlayFrame brand + Chrome Web Store art at exact pixel sizes.
// Run on a Mac with Chrome: node brand/render.cjs [chrome path]
// Captured at 2x and downsampled with sips, so text stays crisp.
const path = require('path');
const puppeteer = require(path.join(__dirname, '../test/node_modules/puppeteer-core'));
const { execFileSync } = require('child_process');
const url = (f) => 'file://' + path.join(__dirname, f);
const OUT = __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const shots = [
  {
    file: 'shot-1-pause-proof.png',
    head: 'Stop X pausing your videos.',
    sub: 'Press play. Stay playing.',
    img: '../store/shot-1-windowed-fullscreen.png',
  },
  {
    file: 'shot-2-photo.png',
    head: 'One key. Video, photos and GIFs.',
    sub: 'F opens a windowed player. The shrink icon sets you back exactly where you were.',
    img: '../store/shot-2-photo-expanded.png',
    pos: 'center 52%',
  },
  {
    file: 'shot-3-keys.png',
    head: 'YouTube keys, on every site.',
    sub: 'The shortcuts you already know, on any web player.',
    chips: [['F', 'Fullscreen'], ['Space', 'Play'], ['J L', '10s'], ['M', 'Mute'], ['0-9', 'Jump']],
    img: '../store/shot-1-windowed-fullscreen.png',
    pos: 'center 34%',
  },
  {
    file: 'shot-4-one-video.png',
    head: 'One video at a time.',
    sub: 'Expand one and the others pause. Videos that scroll away stay quiet.',
    img: '../store/shot-4-feed.png',
  },
  {
    file: 'shot-5-settings.png',
    head: 'Per-site settings. Nothing leaves your browser.',
    sub: 'Choose where it runs, where the keys work, and how big the window opens.',
    img: '../store/shot-3-settings.png',
  },
];

(async () => {
  const exe = process.argv[2] || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
  const browser = await puppeteer.launch({
    executablePath: exe, headless: true, pipe: true,
    args: ['--no-sandbox', '--disable-gpu', '--force-color-profile=srgb', '--font-render-hinting=none'],
  });

  const render = async (file, w, h, out, setup, arg, scale = 2) => {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
    await page.goto(url(file), { waitUntil: 'load' });
    if (setup) await page.evaluate(setup, arg);
    await sleep(400);
    const box = await page.evaluate(() => {
      const c = document.querySelector('.canvas').getBoundingClientRect();
      const res = { clipped: [] };
      document.querySelectorAll('h1, .sub, .chips, .lock, .byline, .win, .pill').forEach((el) => {
        if (!el.textContent.trim() && !el.className.includes('win')) return;
        const r = el.getBoundingClientRect();
        if (r.left < -1 || r.top < -1 || r.right > c.width + 0.6 || r.bottom > c.height + 0.6) {
          res.clipped.push({ sel: el.className, rect: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)] });
        }
      });
      const win = document.querySelector('.win');
      const chips = document.querySelector('.chips');
      if (win && chips && chips.textContent.trim()) {
        const w = win.getBoundingClientRect();
        const ch = chips.getBoundingClientRect();
        if (ch.bottom > w.top + 1) res.clipped.push({ sel: 'chips-over-window', rect: [Math.round(ch.bottom), Math.round(w.top)] });
      }
      const h1 = document.querySelector('h1');
      res.headline = h1 ? [Math.round(h1.getBoundingClientRect().height), h1.textContent.trim()] : null;
      return res;
    });
    const png = path.join(OUT, out);
    await page.screenshot({ path: png, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
    if (scale !== 1) execFileSync('sips', ['-z', String(h), String(w), png, '--out', png], { stdio: 'ignore' });
    console.log('wrote', out, w + 'x' + h, box.clipped.length ? 'CLIPPED ' + JSON.stringify(box.clipped) : 'layout ok', JSON.stringify(box.headline));
    if (box.clipped.length) process.exitCode = 1;
    await page.close();
  };

  await render('promo.html', 440, 280, 'promo-440x280.png');
  await render('marquee.html', 1400, 560, 'marquee-1400x560.png');

  for (const s of shots) {
    await render('shot.html', 1280, 800, s.file, (cfg) => {
      document.getElementById('head').innerHTML = cfg.head;
      document.getElementById('sub').textContent = cfg.sub;
      document.getElementById('chips').innerHTML = (cfg.chips || []).map(([k, label]) =>
        '<span class="chip"><kbd>' + k + '</kbd>' + label + '</span>').join('');
      const img = document.getElementById('shot');
      img.src = cfg.img;
      if (cfg.pos) img.style.setProperty('--pos', cfg.pos);
    }, s);
  }

  // Manifest icons (small sizes use the simplified mark) and the store icon.
  // The SVG is inlined as a data URI: an <img src="file://..."> inside an
  // about:blank page is blocked, which used to leave a broken-image placeholder
  // in the PNGs (and in the Chrome Web Store listing icon).
  const fs = require('fs');
  const icon = async (n, art, svg, out, bg) => {
    const page = await browser.newPage();
    await page.setViewport({ width: n, height: n, deviceScaleFactor: 4 });
    const pad = (n - art) / 2;
    const data = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(__dirname, svg)).toString('base64');
    const background = bg || 'transparent';
    await page.setContent('<style>html,body{margin:0;background:' + background + '}img{position:absolute;left:' + pad + 'px;top:' + pad + 'px;width:' + art + 'px;height:' + art + 'px}</style><img src="' + data + '">');
    await page.evaluate(async () => { const i = document.querySelector('img'); if (i.decode) { try { await i.decode(); } catch (e) {} } });
    await sleep(150);
    const png = path.join(OUT, out);
    await page.screenshot({ path: png, omitBackground: !bg, clip: { x: 0, y: 0, width: n, height: n } });
    execFileSync('sips', ['-z', String(n), String(n), png, '--out', png], { stdio: 'ignore' });
    console.log('wrote', out);
    await page.close();
  };
  await icon(16, 16, 'logo-small.svg', 'icon-16.png');
  await icon(32, 32, 'logo-small.svg', 'icon-32.png');
  await icon(48, 48, 'logo.svg', 'icon-48.png');
  await icon(128, 128, 'logo.svg', 'icon-128.png');
  await icon(128, 128, 'logo.svg', 'store-icon-128.png', '#ffffff');

  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
