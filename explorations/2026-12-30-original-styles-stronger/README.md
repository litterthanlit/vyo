# The five original styles, stronger

Contour, Obsidian, Alabaster, Optics and Riso, remastered. Same materials, grounds, palettes and glider as
`../2026-11-23-editorial-grammars/h-v3-hypher-styles/`, with the labels, the torn lower half, the halos and the second
line of grey text taken out. Collage is being worked on separately.

- `drawings.js`: the glider and the Redis key as closed faces. Each face reports how far a point is from its lit edge.
- `styles.js`: the five prints, adapted from the skill's `luminous-page.js`. The skill itself is not changed.
- `render.mjs`: `node render.mjs [style ...] [hypher|redis] [--sheets]`, after `npm install` in `.cursor/skills/vyo`.

Scan data still drives texture. Every folder is one fine pleat across each face, as wide as the square root of its lines
allows (all styles but Contour, which is drawn from shape alone). In Optics the three largest folders set the heights of
the three slices. The line count under the headline is the scan's own.

## Grit

The clean prints were "a bit too clean". `grit.js` puts one dial on each style, `grit` from 0 (the clean print, unchanged) to 1.
The faces are first exposed as light or ink, then dragged through a wake, then screened, plotted or printed.

- `node render.mjs mid raw` prints `<style>-<subject>-mid.png` and `-raw.png`; `--grit=0.7` prints any setting as `-dial.png`.
- Mid is 0.45 in every style, raw is 1. The numbers are in `GRIT` in `render.mjs`.
- Each stratum of the wake is one file, in path order: its line count sets the height and how far it moves, its name the direction,
  the length of the trail and whether it carries red. All slow noise (wear, dry ink, hills, light streaks) is read from a grid of
  file lengths. Fine grain is a fixed hash.
- A clear zone around the words fades anything the wake sends there.

The full-size PNGs are not in git. Run the render scripts to make them again in `out/`. `out/compare.webp` shows the originals, mid, raw and clean, from top to bottom.
