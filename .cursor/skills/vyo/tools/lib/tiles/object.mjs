// Turns the object in a spec into two sets of grid cells: source text and tiles.
import { parsePath } from "../geometry.mjs";
import { FIELD } from "./theme.mjs";
import { key, rng } from "./util.mjs";

const inside = (rings, x, y) => {
  let hit = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
export const rowsOf = (columns) => Math.round((FIELD.height * columns) / FIELD.width);

/** Later layers paint over earlier ones; "cut" removes cells, and `clip` only repaints cells already there. */
function paint(object, columns) {
  const cells = new Map();
  const rows = rowsOf(columns);
  if (object.mask) {
    object.mask.forEach((line, i) => [...line].forEach((c, x) => {
      if (c === "T" || c === "#") cells.set(key(x, rows - object.mask.length + i), c === "T" ? "text" : "tiles");
    }));
    return cells;
  }
  const unit = FIELD.width / columns;
  for (const layer of object.layers) {
    const { rings } = parsePath(layer.path);
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
      if (!inside(rings, (x + 0.5) * unit, FIELD.height - (rows - y - 0.5) * unit)) continue;
      if (layer.as === "cut") cells.delete(key(x, y));
      else if (!layer.clip || cells.has(key(x, y))) cells.set(key(x, y), layer.as);
    }
  }
  return cells;
}

/**
 * The object on a grid of `columns`. Each cell's `turn` is its distance from the seam where text meets tiles: how near
 * a letter is to becoming a tile.
 */
export function rasterise(object, columns, seed) {
  const random = rng(seed);
  const all = [...paint(object, columns)].map(([k, as]) => {
    const [x, y] = k.split(",").map(Number);
    return { x, y, as };
  });
  const measure = () => {
    for (const c of all) c.turn = Infinity;
    const tiles = all.filter((c) => c.as === "tiles");
    for (const a of all) if (a.as === "text") for (const b of tiles) {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < a.turn) a.turn = d;
      if (d < b.turn) b.turn = d;
    }
  };
  measure();
  // The seam dissolves: a few letters step out as single tiles, and a few letters hang on among the tiles.
  const reach = object.dissolve ?? 0;
  const flips = all.filter((c) => (c.as === "text" ? c.turn < reach + 1 && random() < 0.5 - c.turn * 0.09 : c.turn < 2 && reach && random() < 0.22));
  for (const c of flips) { c.loose = c.as === "text"; c.as = c.loose ? "tiles" : "text"; }
  if (flips.length) measure();
  const pick = (as) => new Map(all.filter((c) => c.as === as).map((c) => [key(c.x, c.y), c]));
  return { text: pick("text"), tiles: pick("tiles"), columns, rows: rowsOf(columns) };
}
