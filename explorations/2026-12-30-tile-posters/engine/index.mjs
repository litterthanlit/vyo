// spec + data -> a checked layout and its SVG. Nothing here knows about any one project.
import { checkArt } from "./checks.mjs";
import { colourTiles, folderColours } from "./colour.mjs";
import { mixes, packings } from "./pack.mjs";
import { layPassage } from "./passage.mjs";
import { COLUMNS, rasterise } from "./silhouette.mjs";
import { COLOURS, GROUNDS, PAGE, drawPoster } from "./svg.mjs";
import { assert } from "./util.mjs";

const PALETTE = ["pine", "abyss", "pink", "crimson", "lilac", "straw", "cobalt", "bone", "mint"];
const IDEAL = 5; // mean cells per tile

// Grids that can hold the tiles, the best fit first, unless the spec names one.
function grids(object, count, seed) {
  const options = (object.columns ? [object.columns] : COLUMNS).map((columns) => rasterise({ ...object, dissolve: 0 }, columns, seed));
  const usable = options.filter((o) => mixes(count, o.tiles.size).length);
  assert(usable.length, `the object cannot hold ${count} tiles; its tile region is ${options.map((o) => o.tiles.size).join(", ")} cells. Change columns, or move the split between text and tiles`);
  const off = (o) => Math.abs(Math.log(o.tiles.size / count / IDEAL));
  // A calmer seam leaves fewer single tiles to place, so a clean one is the second choice on each grid.
  return usable.sort((a, b) => off(a) - off(b)).flatMap((clean) => (object.dissolve ? [rasterise(object, clean.columns, seed), clean] : [clean]));
}

export function compose(spec, data, fonts) {
  const began = performance.now();
  const count = data.units.length;
  const palette = (spec.palette ?? PALETTE).filter((name) => COLOURS[name] !== GROUNDS[spec.ground ?? "paper"]).map((name) => {
    assert(COLOURS[name], `unknown colour ${name}`);
    return COLOURS[name];
  });
  const seed = spec.seed ?? 1;
  const colours = folderColours(data.units, palette);
  // Colour a few packings and keep the one with the fewest twins and one-cell tiles. Move to the
  // next seed or grid only if the first cannot be packed or coloured cleanly.
  let best = null;
  const from = [0, 1, 2].flatMap((round) => grids(spec.object, count, seed + round * 101).map((grid) => ({ grid, seed: seed + round * 101 })));
  for (const start of from) {
    let tried = 0;
    for (const packed of packings(start.grid.tiles, count, start.seed)) {
      const result = colourTiles(packed, data.units, colours, start.seed + tried);
      result.grid = start.grid;
      result.score = result.clashes * 1000 + result.twins * 2 + result.tiles.filter((t) => t.s === 1).length;
      if (!best || result.score < best.score) best = result;
      tried++;
    }
    if (best?.clashes === 0) break;
  }
  assert(best, `no packing of ${count} tiles; try another seed, or move the split between text and tiles`);
  assert(best.clashes === 0, `${best.clashes} touching tiles share a colour; add colours to the palette`);
  const { grid } = best;
  const letters = layPassage(data.text, grid, spec.passage, seed + 11);
  const cell = (PAGE.width - 2 * PAGE.margin) / grid.columns;
  const full = { ...spec, caption: spec.caption.replace("{count}", count) };
  checkArt({ spec, data, tiles: best.tiles, slots: grid.tiles, letters });
  const svg = drawPoster({ spec: full, letters, tiles: best.tiles, cell, rows: grid.rows, palette: palette.slice(0, 4), fonts });
  const sizes = Object.entries(Object.groupBy(best.tiles, (t) => t.s)).map(([s, l]) => `${l.length}x${s}`).join(" ");
  return { svg, cell, rows: grid.rows, cells: [...grid.text.values(), ...grid.tiles.values()], note: `${count} tiles (${sizes}), ${grid.columns} columns, ${letters.length} letters, ${best.twins} twins, solved in ${((performance.now() - began) / 1000).toFixed(1)}s` };
}
