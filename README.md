# PlayFrame, by Lokey Labs

Video keys, keep playing, windowed fullscreen. One small Chrome extension, one settings page,
no tracking.

- **Keep playing on X.** A video you started can be paused only by you, or by X scrolling it
  away. X's own player stops calling `pause()` on it behind your back.
- **Windowed fullscreen with `F`.** The video under your pointer fills the browser window, starts
  playing and unmutes. `F` or `Escape` puts it back exactly where it was. Built in; no second
  extension needed.
- **keyboard shortcuts on every video on every site**, on the windowed video, else the one under the pointer,
  else the one you started: `Space`/`K` play-pause, `J`/`L` back/forward 10s, `←`/`→` 5s,
  `0`-`9` jump to 0-90%, `Home`/`End`, `↑`/`↓` volume, `M` mute, `<`/`>` speed, `,`/`.` frame
  step while paused.
- **One video at a time.** Starting any video pauses the others on ordinary sites, but an
  autoplay never stops one you started. Video-call pages (Google Meet, Zoom web, Teams, and the
  rest of the list in `src/shared/settings.js`) are off by default (enable per site in the
  toolbar popup); WebRTC streams
  (`srcObject`) are never managed even on other pages.
- **Tidy scrolling.** A playing video that goes more than 20% off screen is paused, whether you
  scrolled it away or swiped to the next item in a carousel. Never on YouTube, on any YouTube
  host or embed, which handles its own mini-player. Switching tabs never pauses anything.
- Click a video's picture to play or pause it.

It collects nothing: see [PRIVACY.md](PRIVACY.md).

## Install

From the Chrome Web Store (link goes here once it is live), or from source:

1. `chrome://extensions` → turn on **Developer mode**.
2. **Load unpacked** → pick this folder.
3. Reload any open tabs.

Everything the two extensions Lokeyframe replaces used to do, and where it lives now: [PARITY.md](PARITY.md).

## Testing

`content.js` and `bridge.js` at the repo root are built files: edit `src/content/*.js` (one module per job:
input, keys, windowed fullscreen, media overlay, frames, the X guard), then `npm install && npm run build`.
`npm run check` fails if the committed build is out of date. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

`npm test` (after `cd test && npm install`) runs every headless suite. `CHROME=/path/to/chrome npm test` picks
the browser. `cd test && node standalone.js "/path/to/Chrome"` loads `content.js` alone in a
headless Chrome over a local page with test videos and checks windowed fullscreen with trusted
keyboard and mouse input. X itself needs a login, so the X-only behaviour is checked by hand;
what was measured is in [FINDINGS.md](FINDINGS.md).

## Debugging

`window.__xvkLog` in DevTools holds the last 300 key, play and pause decisions.

## Icons

`icons/make.sh` redraws them with ImageMagick.

## License

MIT, see [LICENSE](LICENSE).
