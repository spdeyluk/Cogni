# kled.ai — measured reference (2026-12-09)

The look Cogni's "Lab" rebrand copies. Measured from the live page with
getComputedStyle; the site is built in Framer.

## Type
- Face: **PP Neue Montreal** (Pangram Pangram; commercial — needs a licence
  to ship; free only for personal use). Weights in use: Book 400, Regular 400,
  Medium 500. Tags use a mono (Aeonik Fono).
- Until a licence is bought: SF Pro on iOS, `Inter`/system-ui on the web.
  Same neo-grotesque bones; the distinctive moves are the *weights and
  sizes*, not the face.
- Hero: 48px / 57.6px line (1.2), weight **400**, tracking normal, #0E1014, centred.
- Subtitle: 18px / 21.6px, Book 400, tracking 0.01em, #737C95.
- Section title: ~28px regular, with a thin circled-arrow link icon.
- Nav link: 14px / 14px, 400, tracking 0.01em, #0E1014; muted link #737C95.
- Small / banner: 12px / 14.4px, tracking 0.01em, #15254E.
- Eyebrow above a section: 28×1px rule, then 14px #737C95 text (sentence case).
- Tag pill ("STORIES", "PRODUCT UPDATE"): mono caps ~11px, #15254E on #EFF0F3, 6px radius.

## Colour
| token | value | use |
|---|---|---|
| paper | `#FDFDFB` | page background (warm off-white) |
| surface | `#EFF0F3` | cards, logo tiles, quiet buttons, tags |
| line | `#DCDEE4` | rules, dividers, pressed quiet text |
| ink | `#0E1014` | headlines, nav |
| navy | `#15254E` | primary button hover/press, small text, tag text |
| slate | `#505C7A` | **the** action colour (primary button) |
| muted | `#737C95` | secondary text |
| faint | `#969DAF` | tertiary text |
| ghost | `#B9BECA` | placeholder logos, "Backed by…", dot texture |
No gradients, no glows, no hairline borders on cards, no drop shadows.

## Buttons
- Primary: 40px tall, radius **10px**, padding 0 24px, 16px Medium, tracking
  0.01em, `#505C7A` fill, `#EFF0F3` text. Hover/press: `#15254E` fill,
  `#DCDEE4` text. No border, no shadow.
- Secondary: same box, `#EFF0F3` fill, `#15254E` text, trailing thin
  `arrow.right.circle` icon 14px (padding-right 40px when the icon is there).
- Nav pill ("Download App"): 36px tall, 14px, same radius and fill.
- Floating card ("Download the Kled App"): 48px, radius 12px, `#EFF0F3`.

## Texture
Hero background is a WebGL canvas: tiny 2px squares on a ~6px grid, light
grey, density drifting like a halftone map, fading to the page colour before
the content. Native port: `DotMatrix` in `ios/Cogni/Cogni/Theme.swift`.

## Cards / sections
- Cards: `#EFF0F3` on `#FDFDFB`, ~16px radius, generous padding, no border.
- Media cards: 16px radius, dark gradient `rgba(14,16,20,0) → .75` for captions.
- Blog rows: date in ghost grey, title regular, divider `#DCDEE4`, tag pill right.
