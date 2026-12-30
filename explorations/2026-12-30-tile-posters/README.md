# Tile posters

The V poster in `../2026-12-30-reads-draws` turned into a style that can explain any repo. Each poster is one bold object that says what the project does. Part of the object is real source, one character per cell; the rest is colour tiles, one per file.

| Project | Object | Tiles | Source |
| --- | --- | --- | --- |
| Leaflet | map pin | 83 files | npm `leaflet` 1.9.4, BSD-2-Clause, (c) Volodymyr Agafonkin, CloudMade |
| Nodemailer | envelope | 33 files | npm `nodemailer` 7.0.13, MIT-0 (later versions ship only built code) |
| Passlib | padlock | 65 files | PyPI `passlib` 1.7.4, BSD, (c) Assurance Technologies |
| Tone.js | two joined notes | 185 files | npm `tone` 15.1.22, MIT, (c) Yotam Mann |
| Express | road that forks, one route lit | 114 named functions | npm `express` 4.22.3, MIT, (c) TJ Holowaychuk and others |

A bigger tile has at least as many lines. A folder keeps one colour, or two if it holds over a third of the files; colours repeat when folders outnumber them. The shape is the punctuation a file uses most beyond what the others predict. Position means nothing. Coloured marks on black are characters of the passage, not files.

**Spec** (`specs/<name>.json`): `name`, `headline` (two lines, eight words at most), `caption` (`{count}` is filled in and must come first), `source`, `ground` (`paper`, `straw`, `pink`), `palette` (colour names, most used first), `unit` (`file` or `function`), `passage` (`file`, `from` = its first words, `swell` = how far from the seam punctuation turns solid, `open` = share of words that lose their black).

`object.layers` are SVG paths on a 36 by 40 field, painted in order as `text`, `tiles` or `cut`; `clip` repaints only what is there. `object.mask` is the alternative: rows of `T`, `#` and `.`. `columns` (18, 24, 27, 36, 54) sets the cell and is chosen from the tile count if left out. `dissolve` is how far the seam breaks up. If the tiles do not fit, the engine says so; it never adds or drops one.

**Render**: `node render.mjs [name ...] [--series]` writes PNG and SVG to `out/`. It needs `npm install` in `.cursor/skills/vyo` and, if Playwright has no browser, `VYO_CHROMIUM`. It stops on a wrong count, overlap, hole, two touching tiles of one colour, or type that leaves the margins or meets the art.

**New project**: unpack the package without running it, `vyo scan <dir> --out scan.json`, write the spec, `node snapshot.mjs <name> <dir> scan.json`, then render. Snapshots in `data/` keep the picture fixed.
