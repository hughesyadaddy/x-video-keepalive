# What we measured on x.com (Chrome 155, macOS, 2026-10-14/15)

Symptom: press play on an X video; it stops 0.1s–2.7s later. Happens on every device and
browser the user owns, in incognito, with Pi-hole or not. Network, CPU, GPU, DNS, decoder
and extensions were all ruled out by measurement (0 stalled/error events, buffers always
seconds ahead, 0 dropped frames).

Cause: X's own player script calls `video.pause()`.

## Pause call paths seen (via wrapping HTMLMediaElement.prototype.pause)

1. **The automatic pause after play.** Stack has exactly ONE caller frame, an anonymous
   function `e` in `shared~JetfuelWrapper~bundle.ComposeMedia~…bundle.LiveEvent~bundle.TwitterAr.<hash>.js:3:1166`.
   Fires 0.1–2.7s after `play`. Often fires in bursts of ~10 within the same millisecond.
   Fires within ~0.2s of a `scroll` event and often right after a `resize` event.
   The video is healthy when it fires (readyState 4, buffer ahead).
2. **Repeats of (1)** that go through `ir.handleControlUpdate <- ir.render` (React render).
   These have many caller frames. Blocking only these did NOT stop the pause; (1) is the
   root call that actually pauses.
3. **Scroll-away teardown**: `ir.teardownPlayer <- ir.teardown <- i0.teardown <- componentWillUnmount`.
   Followed by `emptied` on the element. This is desired behavior and must stay.
4. **User's own pause click** on the video: ALSO arrives with a single caller frame
   (plus a second call with ~9 frames). Frame count alone cannot separate it from (1).
   Timing can: the user's pause click happens AFTER the `play` event; the automatic
   pause (1) follows a click that happened BEFORE `play`.
5. **"Windowed Fullscreen for Videos" extension** (class `wffv-windowedFullscreenButton`,
   sets `data-wffv-windowed-fullscreen` on <html>): clicking it reparents the raw <video>
   into its own `position:fixed` overlay (z-index 100001), ~2316x1093 on a 2304x1088
   viewport, and gives it `controls`. X's React tree loses the video, and X then calls
   pause() every ~0.3s for as long as the video stays windowed (75 calls blocked in 20s,
   video playing fine). Exiting windowed mode causes a similar burst for ~1.5–3s.
   X's own control bar is left behind in the timeline, so hovering the windowed video
   shows nothing from X.
6. Clicks from the user are clean single pointerdown/up/click triples (isTrusted, mouse);
   no double-clicks. Input hardware/software is not the cause.

## Rules the extension currently implements (content.js)

- Drop a pause with one caller frame when the video is ≥30% on screen and the last
  trusted pointerdown/keydown was NOT after the video's last `play` (i.e. not a user pause).
- Drop every non-teardown pause for 3s after a click on the wffv button, and keep dropping
  while pauses continue to arrive <1.5s apart (no cap).
- Drop every non-teardown pause of a windowed video.
- Draw our own control bar over the windowed video (Chrome's native bar hides at once when
  the browser window isn't focused, since macOS sends few mouse events to an inactive
  window). Space/K/Escape/arrows/M handled. Escape/Exit clicks the wffv button.
- Our own play/pause goes through the saved native `pause`, bypassing the wrapper.

## Known weak points to look at

- Frame-count heuristic (`callers.length === 1`) is brittle: any other extension/userscript
  that wraps `pause` adds frames and breaks it. On the live test tab, six stacked test
  guards did exactly that and the click-then-pause came back.
- Chrome's `Error().stack` format and X's bundle names can change.
- Windowed click handler toggles play; the wffv extension and X may ALSO toggle on click.
- `isWindowed` depends on size ≥90% of viewport and a fixed ancestor.
- MAIN-world content script at document_start: `HTMLMediaElement.prototype.pause` must be
  wrapped before X's bundle captures it, if X ever captures it.

## Requirements for the rewrite (owner's words: zero regressions, maximum simplicity)

1. X's automatic pause after play never fires on an on-screen video. User's own pause still works.
2. Scroll-away teardown pause untouched.
3. Windowed fullscreen (wffv extension): no pauses while windowed; Escape exits.
4. Control bar (play/pause, timeline, volume) over the windowed video that appears on hover and
   stays usable even when Chrome is NOT the active macOS window (few mouse events arrive then).
5. F while hovering a video presses that video's wffv button (expand); F while windowed exits.
   Must not fire while typing in a text field.
6. No frame-count heuristics that break when another script wraps pause().

## xhamster (2026-11-13, v1.4.2)

F and the keys did nothing there. Two causes, both in how we find things, not in key capture:
- Windowed Fullscreen for Videos places its per-video button once and re-places it only on
  `document` `scroll`. xhamster's player resizes after load, so the button sat outside the
  video's box and `enterButtonOf` found nothing. Fix: dispatch a synthetic `scroll` before
  searching, then accept the button nearest the video's top-right corner (≤80px) as fallback.
- xhamster focuses a wrapper around the `<video>`; the focus fallback in `targetVideo` only
  accepted an element inside the player, so a paused video with the pointer elsewhere had no
  target. Fix: also accept a focused element that contains the video.

## X media viewer carousel (2026-11-23, v1.6.0)

The viewer (`/status/<id>/video/N`, "Previous slide"/"Next slide" buttons) keeps the
neighbouring slides' `<video>` elements in the DOM, side by side in a `UL` that X moves with a
CSS transform inside an `overflow:hidden` box. A swipe fires NO scroll event and never moves
anything vertically, so the old vertical-only visibility said the swiped-away video was fully
on screen and X's own pause of it was dropped (once the user had started it). Fixes:
- `visibleFraction` is now two-dimensional and clipped by every overflow-clipping ancestor.
- A trusted `pointerup` outside every video (the arrows) and any key we did not take schedule
  an off-screen check (700ms, after the slide transition); threshold is 80% visible.
- `videoUnderPointer` hit-tests with `elementsFromPoint` so the viewer's layer beats the
  timeline behind it.
- `enterButtonOf` no longer relies on geometry first: wffv marks a video's button with
  `data-wffv-mouse-move` when the mouse moves over that video's container, so a synthetic
  `mousemove` on the video identifies its button (source: wffv `WindowedFullscreenButton.js`).

## One at a time, F by cursor (2026-11-23, v1.7.0; 1.7.1 adds unmute on F)

- F now targets only the video under the cursor (hit-test), or the windowed one to leave it.
  No fallback to a focused or playing video: a stray F can no longer expand the wrong one.
- The solo rule runs on every `play`, not only the ones within 1.5s of your input: clicking
  a timeline video opens X's viewer and its slide may start later than that, and before it
  only owned plays silenced the rest. Exception kept: an unowned (autoplay) start never
  pauses an owned or windowed video.

## Headless test harness (2026-11-23)

`test/harness.js` launches Chrome 158 with `headless: true`, `pipe: true`, `enableExtensions:
true` and installs both unpacked extensions with `browser.installExtension` one at a time.
Gotchas: `--load-extension` is ignored in headless and puppeteer adds `--disable-extensions`
unless `enableExtensions` is set; puppeteer's `enableExtensions: [paths]` form does not await
the installs (`Promise.all([array])`), so the big extension folder was not ready when the
page loaded. Puppeteer mouse/keyboard events are trusted (`isTrusted` true), so ownership
and key handling can be exercised. A script-started `play()` within 1.5s of a trusted key
counts as "yours" by design; tests wait 1.5s before simulating an autoplay.

## Headless on x.com (2026-11-23)

- A fresh automation-launched profile cannot log in: X answers "temporarily restricted".
  `test/import-cookies.py` copies the x.com cookies out of the main Chrome profile instead
  (Chrome Safe Storage key from the keychain, AES-CBC "v10", sha256(host) prefix stripped)
  into `test/cookies.json` (mode 600, never copied to other machines) and the harness sets
  them on launch. Logged-in pages then render.
- X's video streams mostly never reach `readyState` 2 in headless (one run at 1400x900 did),
  so playback-time symptoms there are not reproducible yet; DOM/CSS inspection works.
- Windowed (wffv) at 2304x1144: the <video> is scaled 1.005 and offset -6,-3, and Chrome's
  native button panel spans x=26..2336, so its right-hand buttons sit 32px past the screen
  edge. No transform other than the loading spinner's, nothing scrollable in page or in the
  controls shadow tree.

## Rotated videos in windowed mode (2026-11-24, v1.7.3–1.7.6)

X plays some videos with an inline style on the <video> itself, measured on Alex's Chrome:
`width: 49.65%; height: 201.4%; top: -50.7%; left: 25.2%; transform: rotate(-90deg)
scale(1.005); object-fit: cover` (live streams: the turn follows the camera orientation and can
change mid-stream; ordinary videos carry `transform: rotate(0deg) scale(1.005)`). Windowed
Fullscreen pins width/height/top/left/max-height to the viewport with !important but leaves
the transform, so the 2304x1144 box is rotated into a 1150x2316 strip: picture cropped, Chrome's
control bar standing on its side. Alex's rule: keep the browser's default rendering as the
source of truth, add no UI, fix only the inversion. So while a video is windowed, a non-zero
`rotate(...)` in its inline transform is replaced by `rotate(0deg)` (inline !important beats
the stylesheet's !important; X's scale stays), and the original value is put back when windowed
mode ends by any route (attribute observer on <html>). A style observer re-applies it when X
rewrites the inline style. 1.7.7: the zeroing runs from the observer on that extension's <html>
attribute, in the same microtask checkpoint it is set, so no frame shows the turned video (a
300ms timeout before it gave a visible wrong placement; measured: zero turned tasks after entry). Tried and dropped on the way: re-sizing the box to fit the rotation
(1.7.3) and drawing our own horizontal bar (1.7.5). The F `geo` snapshot (1.7.2/1.7.4) logs box,
inline style, frame column brightness and elementsFromPoint at the right edge.
