# Architecture (refactor contract)

Why: `content.js` is one 880-line closure. Everything shares state through `let`s, so nothing can be read, tested or changed on its own. Best practice for MV3 content scripts (Chrome docs, esbuild/IIFE guides): small ES modules in `src/`, a thin entry, one bundler step that emits a single self-contained classic script per manifest entry, no runtime `import`.

## Build

- `npm run build` runs `scripts/build.mjs` (esbuild, `format: iife`, `target: chrome111`, no minify, no source maps in the package).
- Entries: `src/content/index.js` -> `content.js` (MAIN world), `src/bridge/index.js` -> `bridge.js` (isolated world), `src/popup.js`, `src/options.js` -> `popup.js`, `options.js`.
- The built files stay committed at the repo root, so "Load unpacked" on the repo folder, the store zip and every test keep working. `npm run check` rebuilds and fails if the committed output is stale.
- Test builds: `node scripts/build.mjs --force-x --out test/.build` emits `content.js` with `__FORCE_X__` true (the X guard on for a local page). Tests must use that instead of string-replacing the source.

## Rules for modules

1. No module-level side effects except in `index.js` and in functions named `install*`. Importing a module does nothing.
2. Shared mutable state lives only in `state.js` (`S`). No module keeps its own copy of a field that another module reads.
3. Modules import what they need by name. Import cycles are allowed (esbuild handles them) only if nothing is used at module top level: every use of an import happens inside a function that runs later, after `index.js` has run. Never read an imported value at top level.
4. Behaviour must not change. Constants keep their values and comments. Every comment that explains a site quirk (X, Reddit, sotwe, RedGifs) moves with its code.
5. Names stay the same as in the old `content.js` unless this file says otherwise.

## Modules (top = leaf)

| # | File | Owns (old content.js names) | Exports |
| - | --- | --- | --- |
| 1 | `config.js` | constants, `onYouTube`, `onX` (`__FORCE_X__ \|\| regex`), `inFrame`, `nativePause` | named consts |
| 1a | `policy.js` | `PAUSE_VISIBLE` rule, `WATCH` thresholds, `hasContentBelow`, `mayPauseOffscreen`, `isOffscreen`: the one place that decides an off-screen pause | `isOffscreen, mayPauseOffscreen, hasContentBelow, WATCH` |
| 1b | `conference.js` | `CONFERENCE_HOSTS`, `onConference`, manifest exclude list | same |
| 1c | `live.js` | `isLiveMedia` (MediaStream on a `<video>`) | same |
| 2 | `state.js` | `S`: `win, overlay, lastInputAt, lastInputTarget, extAt, extLast, settle, mx, my, btn, btnVideo, cfg, claimed` | `S` |
| 3 | `log.js` | `LOG` (`window.__xvkLog`), `log`, `tag` | `log, tag` |
| 4 | `shadow.js` | `roots, playHooks`, attachShadow hook, `scanRoots, allVideos, upOne, hostsOf` | `installShadowHook(), roots, playHooks, scanRoots, allVideos, upOne, hostsOf` |
| 5 | `geometry.js` | `visibleFraction, playerOf, boxOf, within, inputWasOnPlayer` | same |
| 6 | `input.js` | `fieldLike, deepActive, isTextField, extActive`, input and pointer tracking, the 250 ms video-blur loop | `installInput(), isTextField, extActive` |
| 7 | `toplayer.js` | `onTop, toTop, offTop`, the 300 ms top-layer re-raise loop | `toTop, offTop, installTopGuard()` |
| 8 | `scroll.js` | `lockScroll, noScroll`, `saveScroll, restoreScroll` | `installScrollLock(), lockScroll, saveScroll, restoreScroll` |
| 9 | `windowed.js` | `win` handling: `isWindowed, windowedVideo, FIT, applyFit, unrotate, flat, enterWindowed, leaveWindowed, boxWatch, styleWatch` | same |
| 9a | `controls.js` | the windowed video's own control bar: `BAR_ID, mountControls` (play/mute, timeline, time, exit; replaces Chrome's native bar while windowed) | same |
| 10 | `media.js` | `expandable, mediaUnderPointer, openMedia, closeMedia` | same |
| 11 | `frames.js` | `tellParent, grown, iframeOf, GROW, shrink`, message handler, `frameUnderPointer` | `installFrames(), tellParent, grown, frameUnderPointer` |
| 12 | `targeting.js` | `videoUnderPointer, targetVideo` | same |
| 13 | `ownership.js` | `ownedAt, settling, onPlay` (+ registers in `playHooks`) | `installOwnership(), ownedAt, settling` |
| 14 | `watch.js` | `watched, playedAt, known, keeper, soloSweep, pauseIfOffscreen, io, watchVideos` and their timers | `installWatch()` |
| 15 | `offscreen.js` | `pauseOffscreen, scheduleOffscreenCheck`, scroll and pointerup triggers | `installOffscreen(), scheduleOffscreenCheck` |
| 16 | `button.js` | `makeBtn, updateBtn, hideBtn, queueBtn`, `xvk-config` listener | `installButton(), hideBtn, updateBtn` |
| 17 | `keys.js` | the keydown handler (split the `switch` into a `shortcuts.js` table: one function per key), keypress/keyup swallow, click-to-toggle | `installKeys()` |
| 18 | `guard.js` | the `HTMLMediaElement.prototype.pause` wrapper | `installGuard()` |
| 19 | `index.js` | the `__xVideoKeepalive` once-guard, calls every `install*` in the old order | none |

Order of `install*` calls in `index.js` must match the order the old file registered its listeners (capture listeners run in registration order, and the keydown handler must still run before the site's).

## Tests

Each suite in `test/` loads the built `content.js` (or the `--force-x` build). `npm test` runs `test/runall.sh` (headless, offline). `test/real-redgifs-click.js <gifId>` is the one live-network check: it loads a real RedGifs embed and asserts click-to-play toggling. Emulate focus (`Emulation.setFocusEmulationEnabled`) in any such page test, because an unfocused headless page has every `play()` undone by Chrome itself, with or without the extension. Pure helpers (`visibleFraction` maths, `expandable`, `resolve` in the bridge) get plain Node unit tests under `test/unit/` with a tiny DOM stub, no browser.
