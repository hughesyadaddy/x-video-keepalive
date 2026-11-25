# X Video Keepalive

Stops X from pausing a video you just started. One rule: a video you started can be
paused only by you, or by X scrolling it off screen.

On every site, with the "Windowed Fullscreen for Videos" extension installed (the pause rule above is x.com only):
- no pauses while a video is windowed;
- `F` expands the video under the cursor (that one and no other), starts it and unmutes it;
  a video X turns with its own CSS rotation (live streams follow the camera) is shown un-turned
  while windowed, so the browser's default picture and control bar apply; X's rotation returns on exit; `F` or `Escape` while windowed exits;
- YouTube-style keys on the windowed video, else the video under the pointer, else the one you started: `Space`/`K` play-pause, `J`/`L` ±10s, `←`/`→` ±5s,
  `0`–`9` jump to 0–90%, `Home`/`End`, `↑`/`↓` volume, `M` mute, `<`/`>` speed, `,`/`.` frame step (paused).

On every site: a video that starts playing pauses every other playing video (an autoplay
never stops one you started, or the windowed one); clicking a video's
picture toggles play/pause; and a playing video that goes
more than 20% off screen is paused, whether you scrolled it away or swiped to the next
item in a carousel (X's media viewer with its arrows). Switching tabs or unfocusing the
browser does not pause anything.

Debugging: `window.__xvkLog` in DevTools holds the last 300 key/play/pause decisions.

## Testing without touching your Chrome

`cd test && npm install && npm test` runs the extension (and Windowed Fullscreen for Videos
from your Chrome profile) in a headless, muted Chrome over a local page with three videos:
one-at-a-time rule, autoplay never stopping your video, F expanding and unmuting the video
under the cursor, F leaving, F over nothing. Mouse and keys there are trusted input, which
the Chrome MCP never gave us. X itself needs a login, so X-only behaviour (the pause guard,
the media viewer) is still checked by hand.

## Install

1. `chrome://extensions` → turn on **Developer mode** (top right).
2. **Load unpacked** → pick this folder.
3. **Details** → turn on **Allow in Incognito**.
4. Reload any open x.com tabs.

Chrome shows a "Disable developer mode extensions" notice at startup for unpacked
extensions; dismiss it.

## If it stops working

X's player code changes. The things this relies on are in `FINDINGS.md`: the one
string it looks for in a pause call's stack (`teardown`), the `data-testid="videoPlayer"`
container, and the other extension's `wffv-` class names and button titles.
