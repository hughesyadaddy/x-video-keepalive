# PlayFrame brand kit

One mark, one palette, one set of store sizes. Everything is drawn from `logo-a.svg`; nothing in
the store art is a stock image or an AI reconstruction.

## Palette

| Role | Value |
|---|---|
| Graphite base | `#0B0D12` |
| Surface / panes | `#10141C`, `#20242E` |
| Hairlines | `#2A3140` |
| Ink | `#F7F8FB` |
| Muted text | `#99A2B4` |
| Flame gradient | `#FFB067` → `#FF6558` → `#FF216B` |

Type is the Apple system stack (SF Pro on screen, Helvetica on other systems), headline weight 700
at `-0.032em` tracking, body weight 450.

## Marks

- `logo.svg` (same as `logo-c.svg`) — primary: graphite rounded tile, white frame corners, flame ring with arrowhead,
  white play. Use from 48 px up.
- `logo-small.svg` — optical simplification: no frame corners, thicker ring, larger play. Use at
  16 and 32 px, and for the toolbar.
- `logo-a.svg` (ring with arrowhead) and `logo-b.svg` (flame tile) — alternates kept for reference.

## Files

| File | Size | Use |
|---|---|---|
| `icon-16/32/48/128.png` | exact | manifest icons (copied into `icons/`) |
| `store-icon-128.png` | 128, 96 px art centred | store listing icon |
| `promo-440x280.png` | 440 × 280 | store small promo tile |
| `marquee-1400x560.png` | 1400 × 560 | store marquee |
| `shot-1..5-*.png` | 1280 × 800 | store screenshots |

## Rebuild

```sh
node brand/render.cjs            # Mac with Chrome: 2x capture, sips downsample
cp brand/icon-*.png icons/       # manifest icons
```

`render.cjs` fails the run if any headline, caption or chip row overflows the canvas or collides
with the screenshot window, so a layout regression is caught before the art ships.

Copy for the listing lives in `store/LISTING.md` and `store/description.txt`.
