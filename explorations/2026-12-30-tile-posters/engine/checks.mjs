import { PAGE } from "./svg.mjs";
import { assert, key, touching } from "./util.mjs";

export function checkArt({ spec, data, tiles, slots, letters }) {
  const count = data.units.length;
  assert(tiles.length === count && new Set(tiles.map((t) => t.file)).size === count, "one tile per unit");
  assert(spec.caption.replace("{count}", count).startsWith(`${count} `), "the caption states the true count");
  assert(spec.headline.join(" ").split(/\s+/).length <= 8 && spec.headline.length <= 2, "the headline is short");
  const seen = new Set();
  for (const t of tiles) for (let j = 0; j < t.s; j++) for (let i = 0; i < t.s; i++) {
    const k = key(t.x + i, t.y + j);
    assert(!seen.has(k), `overlap at ${k}`);
    assert(slots.has(k), `tile outside the object at ${k}`);
    seen.add(k);
  }
  assert(seen.size === slots.size, "no holes in the object");
  assert(!letters.some((l) => slots.has(key(l.x, l.y))), "letters and tiles do not overlap");
  tiles.forEach((t, i) => tiles.slice(i + 1).forEach((u) => assert(!touching(t, u) || t.colour !== u.colour, `${t.file} touches ${u.file}`)));
  const ordered = [...tiles].sort((a, b) => a.lines - b.lines || a.s - b.s);
  ordered.forEach((t, i) => assert(i === 0 || t.s >= ordered[i - 1].s, "bigger tile, more lines"));
  assert(!tiles.some((t) => t.colour.toLowerCase() === "#ff6a2b"), "the orange belongs to Vyo");
}

// `boxes` are the rendered bounds of every line of type, measured in the browser.
export function checkType(boxes, cells, cell, rows) {
  const m = PAGE.margin - 1;
  for (const [l, t, r, b] of boxes) {
    assert(l >= m && t >= m && r <= PAGE.width - m + 3 && b <= PAGE.height - m * 0.6, `type inside the margins: ${[l, t, r, b].map(Math.round)}`);
    assert(!cells.some(({ x, y }) => {
      const [cx, cy] = [PAGE.margin + x * cell, PAGE.foot - (rows - y) * cell];
      return cx < r && cx + cell > l && cy < b && cy + cell > t;
    }), "type clear of the art");
  }
  // The sign-off is the last line drawn, and the only one that shares its height with others.
  const [name, ...others] = [...boxes].reverse();
  assert(!others.some((b) => b[0] < name[2] && b[2] + 60 > name[0] && b[1] < name[3] && b[3] > name[1]), "the sign-off clears the headline and caption");
}
