# Vyo logo directions

Four directions for a new Vyo logo, taken from the poster in `../2026-12-30-reads-draws`. **A, Climb, was chosen on 2026-12-30.** The finished logo is in `../../brand/`. It has a new one-colour version, a cleaner join at the foot and slightly more space before the "yo". The files here stay as they were shown.

Start with `out/directions.png`, then `out/a.png` to `out/d.png` for each one in use.

- `directions/<a-d>/`: `mark`, `lockup`, `mono` (one colour), `reversed` and `lockup-reversed` (for black; the background is transparent), and `favicon` (redrawn on a 16-unit grid, and it switches to paper on dark tabs).
- `marks.mjs`: every shape as numbers on its grid. All letters are drawn here, so no font is used in the SVGs.
- `rough/`: the first 22 ideas and the second round.

Render with `node build.mjs`. It needs `npm install` in `.cursor/skills/vyo` and, if Playwright has no browser, `VYO_CHROMIUM`.

One unit is one grid square on the sheets: A is 26 x 22, B is 28 x 24, C is 36 x 24, D is 27 x 20.
