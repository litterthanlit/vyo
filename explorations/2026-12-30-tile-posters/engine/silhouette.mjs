// Turns the object in a spec into two sets of grid cells: text and tiles.
import { assert, key, rng } from "./util.mjs";

// The art area is 36 x 40 units, x 0 to 36 between the margins, y 40 at its foot.
// A cell may be any size that divides the width evenly, so the art always meets the margins.
export const UNITS = 36;
export const COLUMNS = [18, 24, 27, 36, 54];

// Absolute M L H V Q C A Z, flattened to polygons. Arcs are circles or ellipses without rotation.
function polygons(d) {
  const out = [];
  let ring = [];
  let [x, y] = [0, 0];
  const to = (nx, ny) => { [x, y] = [nx, ny]; ring.push([x, y]); };
  const curve = (at) => { for (let i = 1; i <= 24; i++) ring.push(at(i / 24)); [x, y] = ring.at(-1); };
  for (const [, cmd, args] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    const n = (args.match(/-?\d*\.?\d+/g) ?? []).map(Number);
    const size = { M: 2, L: 2, H: 1, V: 1, Q: 4, C: 6, A: 7, Z: 0, z: 0 }[cmd];
    assert(size !== undefined, `path command ${cmd} is not supported, use absolute M L H V Q C A Z`);
    if (size === 0) { out.push(ring); ring = []; continue; }
    for (let i = 0; i < n.length; i += size) {
      const a = n.slice(i, i + size);
      const [px, py] = [x, y];
      if (cmd === "M" && i === 0) { if (ring.length) out.push(ring); ring = []; }
      if (cmd === "M" || cmd === "L") to(a[0], a[1]);
      if (cmd === "H") to(a[0], y);
      if (cmd === "V") to(x, a[0]);
      if (cmd === "Q") curve((t) => [0, 1].map((k) => (1 - t) ** 2 * [px, py][k] + 2 * t * (1 - t) * a[k] + t * t * a[k + 2]));
      if (cmd === "C") curve((t) => [0, 1].map((k) => (1 - t) ** 3 * [px, py][k] + 3 * t * (1 - t) ** 2 * a[k] + 3 * t * t * (1 - t) * a[k + 2] + t ** 3 * a[k + 4]));
      if (cmd === "A") curve(arc(px, py, a));
    }
  }
  if (ring.length) out.push(ring);
  return out;
}
function arc(px, py, [rx, ry, , large, sweep, ex, ey]) {
  const [ax, ay, bx, by] = [px / rx, py / ry, ex / rx, ey / ry];
  const [dx, dy] = [bx - ax, by - ay];
  const h = Math.sqrt(Math.max(0, 1 / (dx * dx + dy * dy) - 0.25)) * (large === sweep ? -1 : 1);
  const [cx, cy] = [(ax + bx) / 2 - dy * h, (ay + by) / 2 + dx * h];
  const from = Math.atan2(ay - cy, ax - cx);
  let turn = Math.atan2(by - cy, bx - cx) - from;
  if (sweep && turn < 0) turn += 2 * Math.PI;
  if (!sweep && turn > 0) turn -= 2 * Math.PI;
  return (t) => [rx * (cx + Math.cos(from + turn * t)), ry * (cy + Math.sin(from + turn * t))];
}
const inside = (rings, x, y) => {
  let hit = false;
  for (const ring of rings) for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};

// Later layers paint over earlier ones; "cut" removes cells, and "clip" only repaints cells already there.
function paint(object, columns) {
  const cells = new Map();
  const rows = Math.round((40 * columns) / UNITS);
  if (object.mask) {
    // One character per cell: T text, # tile, anything else empty. The last row sits on the foot.
    assert(object.columns === columns, "a mask needs its own column count");
    object.mask.forEach((line, i) => [...line].forEach((c, x) => {
      if (c === "T" || c === "#") cells.set(key(x, rows - object.mask.length + i), c === "T" ? "text" : "tiles");
    }));
    return cells;
  }
  const unit = UNITS / columns;
  for (const layer of object.layers) {
    const rings = polygons(layer.path);
    for (let y = -4; y < rows; y++) for (let x = -3; x < columns + 3; x++) {
      if (!inside(rings, (x + 0.5) * unit, 40 - (rows - y - 0.5) * unit)) continue;
      if (layer.as === "cut") cells.delete(key(x, y));
      else if (!layer.clip || cells.has(key(x, y))) cells.set(key(x, y), layer.as);
    }
  }
  return cells;
}

// `turn` is a cell's distance from the seam: how near a letter is to becoming a tile.
export function rasterise(object, columns, seed) {
  const painted = paint(object, columns);
  const random = rng(seed);
  const all = [...painted].map(([k, as]) => {
    const [x, y] = k.split(",").map(Number);
    return { x, y, as };
  });
  const measure = () => {
    for (const c of all) c.turn = Infinity;
    for (const a of all) if (a.as === "text") for (const b of all) if (b.as === "tiles") {
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (d < a.turn) a.turn = d;
      if (d < b.turn) b.turn = d;
    }
  };
  measure();
  // The seam dissolves: a few letters step out as tiles, a few letters hang on among the tiles.
  const reach = object.dissolve ?? 0;
  const flips = all.filter((c) => (c.as === "text" ? c.turn < reach + 1 && random() < 0.5 - c.turn * 0.09 : c.turn < 2 && reach && random() < 0.22));
  for (const c of flips) { c.loose = c.as === "text"; c.as = c.loose ? "tiles" : "text"; }
  measure();
  const pick = (as) => new Map(all.filter((c) => c.as === as).map((c) => [key(c.x, c.y), c]));
  return { text: pick("text"), tiles: pick("tiles"), columns, rows: Math.round((40 * columns) / UNITS) };
}
