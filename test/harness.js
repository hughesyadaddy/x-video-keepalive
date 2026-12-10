// Headless, muted Chrome with both extensions loaded; trusted input via CDP.
const puppeteer = require('puppeteer-core');
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const XVK = path.resolve(__dirname, '..');
const WFFV = path.join(os.homedir(), 'Library/Application Support/Google/Chrome/Default/Extensions/bkcghongfpfngpdobomhdehbffibkjlh/2.0.0_0');
exports.serve = (root) => new Promise((res) => {
  const srv = http.createServer((req, r) => {
    const f = path.join(root || __dirname, req.url === '/' ? 'page.html' : decodeURIComponent(req.url.split('?')[0]));
    if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); }
    const TYPES = { '.mp4': 'video/mp4', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
      '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.js': 'text/javascript',
      '.css': 'text/css', '.html': 'text/html' };
    const type = TYPES[path.extname(f).toLowerCase()] || 'text/html';
    const st = fs.statSync(f);
    const range = req.headers.range;
    if (range) {
      const [s, e] = range.replace('bytes=', '').split('-').map((x) => parseInt(x, 10));
      const end = isNaN(e) ? st.size - 1 : e;
      r.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${s}-${end}/${st.size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - s + 1 });
      fs.createReadStream(f, { start: s, end }).pipe(r);
    } else {
      r.writeHead(200, { 'Content-Type': type, 'Content-Length': st.size, 'Accept-Ranges': 'bytes' });
      fs.createReadStream(f).pipe(r);
    }
  }).listen(0, () => res({ srv, url: `http://localhost:${srv.address().port}/` }));
});
const PROFILE = path.join(__dirname, 'profile'); // holds the X login; never copied anywhere
exports.PROFILE = PROFILE;
exports.launch = async (opts = {}) => {
  const browser = await puppeteer.launch({
    executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    userDataDir: PROFILE,
    headless: opts.headful ? false : true, // Chrome's new headless: extensions work, nothing on screen
    pipe: true,
    ignoreDefaultArgs: ['--hide-scrollbars'], // we are looking for scrollbars
    enableExtensions: true, // --load-extension is ignored in headless; install over the pipe below
    defaultViewport: opts.headful ? null : { width: 1400, height: 900 },
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', ...(opts.args || [])],
  });
  // Installed one by one and awaited: puppeteer's own list form does not await them.
  for (const p of [XVK]) await browser.installExtension(p);
  await exports.loadCookies(browser);
  return browser;
};
// x.com session copied from the main Chrome profile by import-cookies.py (optional).
exports.loadCookies = async (browser) => {
  const f = path.join(__dirname, 'cookies.json');
  if (!fs.existsSync(f)) return;
  for (const c of JSON.parse(fs.readFileSync(f, 'utf8'))) await browser.setCookie(c).catch(() => {});
};
exports.state = (page) => page.evaluate(() => [...document.querySelectorAll('video')].map((v) => ({
  id: v.id || v.currentSrc.split('/').pop().slice(0, 20), paused: v.paused, muted: v.muted, vol: v.volume,
  windowed: !!(v.parentElement && getComputedStyle(v.parentElement).position === 'fixed'),
})));
exports.logs = (page, from = 0) => page.evaluate((n) => window.__xvkLog.slice(n).filter((e) => e.e !== 'blur'), from);
exports.logLen = (page) => page.evaluate(() => window.__xvkLog.length);
