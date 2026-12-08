# PlayFrame — Chrome Web Store submission

Everything the dashboard asks for, ready to paste, plus the art files. Product copy follows the
approved brand brief; behaviour claims are checked against the shipping code (shortcut table in
`src/content/shortcuts.js`).

## Item

- Package: `dist/playframe-2.10.0.zip` (built from this branch; `scripts/pack.sh`)
- Publisher: Lokey Labs
- Visibility: Public
- Category: Tools
- Language: English (United States)
- Mature content: No

## Store listing

Name (45 characters):

```text
PlayFrame — Windowed Fullscreen & X Keep Alive
```

Summary (125 characters):

```text
Stop X videos from randomly pausing. Enjoy windowed fullscreen, YouTube-style shortcuts, and smarter playback across the web.
```

Description: paste `store/description.txt` (plain text, no markdown).

## Graphic assets (`brand/`)

| Asset | Size | File |
|---|---|---|
| Store icon | 128 × 128 PNG, 96 px art centred | `brand/store-icon-128.png` |
| Small promo tile | 440 × 280 PNG | `brand/promo-440x280.png` |
| Marquee (optional) | 1400 × 560 PNG | `brand/marquee-1400x560.png` |
| Screenshot 1 | 1280 × 800 | `brand/shot-1-pause-proof.png` |
| Screenshot 2 | 1280 × 800 | `brand/shot-2-photo.png` |
| Screenshot 3 | 1280 × 800 | `brand/shot-3-keys.png` |
| Screenshot 4 | 1280 × 800 | `brand/shot-4-one-video.png` |
| Screenshot 5 | 1280 × 800 | `brand/shot-5-settings.png` |
| Manifest icons | 16, 32, 48, 128 | `brand/icon-*.png` → `icons/` |

Screenshot footage is Big Buck Bunny (Blender Foundation, CC BY 3.0), credited on the last line of the
description. The screenshots are captured from the built extension running in Chrome: the real windowed player,
shrink icon, per-site settings and multi-video behaviour, on a neutral local feed. No X or YouTube
interface, marks or account details appear, and no control, badge or performance claim is invented.
Neutral feed pages avoid third-party branding and keep the listing compliant.

Rebuild the art with `node brand/render.cjs` on a Mac with Chrome (renders at 2× and downsamples),
then copy `brand/icon-*.png` over `icons/`.

## URLs

| Field | Value |
|---|---|
| Official URL / homepage | https://lokeylabs.com/playframe |
| Support URL | https://lokeylabs.com/playframe/support |
| Privacy policy | https://lokeylabs.com/playframe/privacy |
| Support email | support@lokeylabs.com (Google Group, anyone on the web can post) |

These pages live in the Lokey Labs site (`lokeylabs` repo, PR #3). They must be deployed before
the item is submitted, because the dashboard checks that the URLs resolve.

## Privacy practices tab

Single purpose:

```text
Controls playback of HTML5 videos on web pages: it keeps a video you started from being paused
by the site, adds keyboard shortcuts, and expands a video or image into a window-sized overlay.
```

`storage` justification:

```text
Saves the user's per-site preferences (on/off per site, overlay size and margins, shortcut scope)
in Chrome sync storage. No other data is stored.
```

Host permission justification:

```text
The extension adds shortcuts and the windowed overlay to whatever page contains the video the
user is watching, so it has to run on the pages they visit. It reads no page data and sends
nothing anywhere; the only network traffic is the video the page already plays.
```

Remote code: No, none. Data collection: none — no analytics, no account, no server. Tick the
limited-use compliance boxes.

## Pre-submit checklist

- [x] Name, summary and description rebranded to PlayFrame
- [x] Manifest `name`, `short_name`, action title and options page rebranded (2.10.0)
- [x] Icon set drawn from the master mark, small size optically simplified
- [x] Promo tile, marquee and five screenshots rendered at exact store sizes
- [x] Support email is a real, tested Google Group
- [ ] Lokey Labs `/playframe` pages merged and deployed (PR #3)
- [ ] $5 developer registration paid on the publishing Google account
- [ ] Upload `dist/playframe-2.10.0.zip`, paste copy, attach art, submit for review
