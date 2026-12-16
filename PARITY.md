# Feature parity with the two old extensions

X Video Keep Alive Full Screen replaces both extensions Alex ran side by side: the custom **X Video Keepalive**
(v1.7.7–1.7.8) and **Windowed Fullscreen for Videos** (2.0.0). Nothing from either is left out;
the table says where each behaviour lives now and what checks it.

Live behaviour is measured in [FINDINGS.md](FINDINGS.md). Tests are in `test/`; each one runs
headless and muted on a local page, and `youtube.js` serves a real `https://www.youtube.com`
origin through request interception so the hostname rule is exercised, not stubbed.

## X Video Keepalive

| Old behaviour | Now | Covered by |
| --- | --- | --- |
| X's own `pause()` 0.1–2.7 s after play, in bursts, is dropped on a video you started | same wrapper, unchanged | `xguard.js` 1 |
| Your own pause still pauses (Space, or X's control bar) | same | `xguard.js` 2 |
| A pause within 800 ms of your click **on the player** is yours; a click on Like is not | same | `xguard.js` 3, 4 |
| Scroll-away teardown pause passes through | same (`teardown` token, only on the path that would drop the call) | `xguard.js` 5 |
| Pause burst while the window is resized into/out of windowed fullscreen | same `EXT_WINDOW_MS` / `EXT_ROLLING_MS` windows | `xguard.js` 8 |
| No pause at all while windowed | same | `xguard.js` 8 |
| A video you started is never treated as X's business, even with the pointer elsewhere | same | `xguard.js` 1, 4 |
| Guard only on `x.com` / `twitter.com` | same regex, checked directly | `xguard.js` 10 |
| One video at a time, on every site (autoplay never stops one you started) | restored to every site in 2.7.0 (2.4.0–2.6.3 had limited it to X) | `rules.js` 1 |
| A playing video 20 % off screen is paused, on every site | restored for every playing video in 2.7.0, not just ones you started | `rules.js` 2, `xguard.js` 6 |
| YouTube never pauses on scroll or carousel | one `onYouTube` rule, applied on every pause path, all YouTube hosts and `youtu.be` | `youtube.js` |
| Rotated `<video>` (X live streams) shown upright while windowed, X's transform put back on leave | same | `standalone.js` |
| Video never keeps keyboard focus, so Chrome's own controls can't swallow Esc/Space/F | same 250 ms check | — |
| Keyboard shortcuts on every video: Space/K, J/L, ←/→, 0–9, Home/End, ↑/↓, M, </>, ,/. | same, on the video under the pointer, else focused, else playing | `standalone.js` |
| F is about the video under the cursor only; Esc leaves | same | `standalone.js`, `inputs.js` |
| Keys never fire while typing in a field, including inside shadow roots | same | `inputs.js` |
| Click the picture to play/pause; the site never sees a double toggle | same | `standalone.js` |
| F unmutes and starts a video before expanding it | same | `standalone.js` |
| Windowed control bar | Chrome's own native controls (the "tried and dropped" custom bar stays dropped) | `standalone.js` |
| Debug trail in `window.__xvkLog` | same | — |

| Windowed fullscreen for a video inside an embed is above the page's own top-layer UI (a Reddit sidebar, recent-posts card or toast) | the stretched iframe joins the top layer with our box | `features.js` 4 |
| An expanded image or GIF has the same shrink icon a windowed video has | same button, inside the overlay | `features.js` 1 |
| Expanding a video pauses every other video, carousel or not, across frames | `solo.js`, sent up and down the frame tree | `features.js` 2 |

## Windowed Fullscreen for Videos (2.0.0)

| Old behaviour | Now | Covered by |
| --- | --- | --- |
| A button on every video, in a configurable corner, size and margins (8 corners) | same settings, same 8 places | `rules.js` 3, `settings.js` |
| Click the button to fill the browser window, black background, `object-fit: contain`, page scroll locked | same, mounted in the top layer so site popovers and modal dialogs can't cover it | `rules.js` 3, `standalone.js` |
| A leave button while windowed | same button becomes "leave" | `rules.js` 3 |
| Video keeps its position and playing state through enter/leave | same | `rules.js` 3 |
| Native controls switched on while windowed, removed/restored after | same | `standalone.js` |
| Works inside iframes: the frame is stretched over the top window | same (each frame tells its parent) | `embed.js` |
| Works with shadow-root videos (including server-rendered ones) | same, incl. declarative shadow DOM | `dsd.js` |
| Enable/disable per site, with longest-matching-URL rule | same storage keys (`defaultSettings`, `urlSettings`), so old settings carry over | `settings.js`, `rules.js` 4 |
| No extension on video-call hosts (Meet, Zoom web, Teams, …) | default off on conference hosts; popup per-site override; master off stops every hook | `conference.js`, `masteroff.js`, `livemedia.js`, `unit/conference.mjs` |
| Popup switch for the current site | same, plus an Options button | `settings.js`, `unit/sites.mjs` |
| Right-click the toolbar icon to turn PlayFrame off/on for this site or everywhere | context menu on the action icon | `background.js` |
| Off-screen pause | over 70% off screen pauses, except on YouTube and watch layouts (one big player with a page under it) | `policy.js`, `watchlayout.js` |
| Recalculate button positions on scroll and resize | same, per animation frame | `rules.js` 3 |
| `f` toggles windowed fullscreen | same (already in this extension, and no second extension needed) | `standalone.js` |

## Differences, on purpose

- The old extension's own `<html data-wffv-windowed-fullscreen>` attribute and
  `#wffv-windowedFullscreenContainer` are gone; the built-in box is `#xvk-windowed` with
  `data-xvk-windowed` on `<html>`. Nothing else on a site depended on those names.
- Buttons for every video on the page became one button that follows the video under the
  pointer. Same result on screen, far less DOM churn on feeds with dozens of videos.
- X's live-stream rotation is fixed by dropping only the rotation while windowed (the browser
  keeps drawing everything else), instead of the older attempts that resized the box.
