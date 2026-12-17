# Linear Bits brand

**The Sampled Line** — a perfect 45° line (`y = −x + 64` in the 64-unit grid) rasterized into three
square bits. The bit centers `(16,48)`, `(32,32)`, `(48,16)` sit exactly on the line at a uniform
16-unit spacing; the mark is 180°-rotationally symmetric about `(32,32)`. Linear + bits, literally.

## Files

- `linear-bits-mark.svg` — square mark on the dark tile. Canonical source for every favicon
  (`web/public/favicon.svg`).
- `linear-bits-lockup.svg` — mark + wordmark, dark backgrounds only (ink text is near-white).
  Wordmark face: Space Mono Bold.

## Palette

| Role | Hex |
| --- | --- |
| Tile | `#061615` |
| Line (ink) | `#e5fff9` |
| Outer bits (teal-cyan) | `#4fd3c4` |
| Center bit (spring green) | `#3ad07f` |

## Rules

- Don't skew the line off 45°, reorder the bit colors, or add extra bits.
- Keep the 8-unit margin (line endpoints `(8,56)`–`(56,8)`); artwork must clear the tile's `rx=14` corners.
- In-app lockup (`BrandMark` / `BrandWordmark`) lives in `web/src/shell/BrandLogo.tsx`
  and is rendered across all public landings by `web/src/shell/landing/LandingHeader.tsx`.
