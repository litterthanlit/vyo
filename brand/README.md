# The Vyo logo

A V in one black stroke that climbs back up as three tiles, each about twice the size of the last.

- **Name shown** (header, poster, slide): `logo-lockup`. On black or a dark photo: `logo-lockup-reversed`. SVG first; the PNGs are 1024 wide with a transparent background.
- **Name already nearby**: `mark`, or `mark-reversed` on dark.
- **One colour only** (stamp, engraving, single-ink print): `mark-mono`, or `mark-mono-reversed` on dark. Its tiles stand apart, so do not make one by turning `mark` black.
- **Browser tab and anything under 24px**: `favicon.svg`. Its stroke turns pale when the system is in dark mode.
- **Profile picture**: `avatar-1024.png`, or `avatar-dark-1024.png`. Both are safe in a circle.

**Clear space:** the width of the green tile on every side. **Minimum width:** lockup 64px or 16mm, mark 24px or 6mm, `mark-mono` and favicon 16px.

**Colours:** ink `#0b0b0c`, paper `#f3f1ea`, orange `#ff6a2b`, blue `#3b82f6`, green `#35b47c`.

**Do not** recolour or reorder the tiles, stretch or tilt it, add outlines or shadows, retype the "yo" in a font, or put the colour logo on a coloured or busy background.

Every file comes from `build.mjs`, which also updates the site's logo and favicon. Change the shapes there and run `node brand/build.mjs`; its first lines say what to run after.
