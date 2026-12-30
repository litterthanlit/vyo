# Reads the repo. Draws the poster.

A brand visual for Vyo: one large V on one square grid. The left arm is reading. It prints a real, consecutive passage of `tools/lib/scan/index.mjs`, the code that scans a repo, one character per cell with the whitespace collapsed. Near the foot the punctuation swells into solid shapes, picks up colour, and then becomes tiles. The right arm is drawing.

Each tile on the right arm is one source file of the Vyo skill. There are 95, the same count `vyo scan` reports (it leaves out tests).

- Size: 1 to 4 cells a side, by lines of code. A bigger tile always has more lines. The cut-offs are chosen per format so the tiles fill the arm exactly.
- Colour: the file's folder.
- Shape: the punctuation mark the file uses most beyond what the other files predict.

Position means nothing; it is chosen so that no two touching tiles share a colour. The coloured marks on black are characters of the passage, not files. The orange is used once, for the smallest tile in the logo. The logo is `../../brand/logo-lockup.svg`.

Render with `node build.mjs` (or `node build.mjs poster`). It needs `npm install` in `.cursor/skills/vyo` and, if Playwright has no browser, `VYO_CHROMIUM`. It writes `out/poster` and `out/wide` as PNG, SVG and HTML, and stops if a tile is missing, overlaps, leaves a hole or touches its own colour, or if text leaves the margins.

The data is saved in `data.json`, so later code changes do not alter the picture. To refresh it, run `node snapshot.mjs <scan.json>`, then look for a new layout with `SEARCH=1 node build.mjs` and put the seed it prints in `FORMATS`.
