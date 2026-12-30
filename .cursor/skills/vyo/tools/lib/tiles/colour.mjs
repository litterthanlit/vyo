// Gives every tile a unit and every folder a colour, with no two touching tiles alike.
import { rng } from "./util.mjs";

const byPath = (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0);

/**
 * One colour per folder, biggest folder first; when folders outnumber colours, the least used colour repeats. A folder
 * with over a third of the units gets more shades, or it could not avoid touching itself, and `extra` adds more still.
 */
export function folderColours(units, palette, extra = 0) {
  const size = new Map();
  for (const u of units) size.set(u.folder, (size.get(u.folder) ?? 0) + 1);
  const folders = [...size.keys()].sort((a, b) => size.get(b) - size.get(a) || (a < b ? -1 : 1));
  const used = new Map(palette.map((c) => [c, 0]));
  const map = new Map();
  for (const folder of folders) {
    const n = size.get(folder);
    const share = n / units.length;
    const shades = Math.min(palette.length, (share > 0.8 ? palette.length : share > 0.5 ? 3 : share > 0.34 ? 2 : 1) + extra);
    const mine = [];
    for (let k = 0; k < shades; k++) {
      const colour = palette.filter((c) => !mine.includes(c)).reduce((a, b) => (used.get(b) < used.get(a) ? b : a));
      used.set(colour, used.get(colour) + n / shades);
      mine.push(colour);
    }
    map.set(folder, mine);
  }
  return map;
}

/** `TURNS` swaps, however many tiles there are: the time does not grow with the project. */
const TURNS = 260000;
export function colourTiles(tiles, units, colours, seed) {
  const random = rng(seed);
  const owner = new Map();
  const at = (x, y) => (y + 9) * 99 + x + 9;
  tiles.forEach((t, i) => { for (let y = 0; y < t.s; y++) for (let x = 0; x < t.s; x++) owner.set(at(t.x + x, t.y + y), i); });
  const near = tiles.map((t, i) => {
    const found = new Set();
    for (let k = 0; k < t.s; k++) for (const [x, y] of [[k, -1], [k, t.s], [-1, k], [t.s, k]]) {
      const o = owner.get(at(t.x + x, t.y + y));
      if (o !== undefined && o !== i) found.add(o);
    }
    return [...found];
  });
  // The most lines take the biggest tiles; swaps stay among tiles of one size, so that order always holds.
  const slots = [...tiles.keys()].sort((a, b) => tiles[b].s - tiles[a].s);
  const ranked = [...units].sort((a, b) => b.lines - a.lines || byPath(a, b));
  const held = [];
  slots.forEach((slot, i) => (held[slot] = { unit: ranked[i], colour: colours.get(ranked[i].folder)[0] }));
  const groups = new Map();
  for (const i of slots) groups.set(tiles[i].s, [...(groups.get(tiles[i].s) ?? []), i]);
  const costOf = (i) => near[i].reduce((n, j) => n + (held[i].colour === held[j].colour ? 5 : 0) + (held[i].unit.mark === held[j].unit.mark ? 0.5 : 0), 0);
  for (let n = 0; n < TURNS; n++) {
    const heat = 2.2 * (1 - n / TURNS) ** 1.5 + 0.1;
    const keep = (change) => change <= 0 || random() < Math.exp(-change / heat);
    const a = slots[Math.floor(random() * slots.length)];
    const shades = colours.get(held[a].unit.folder);
    if (shades.length > 1 && random() < 0.4) {
      const [before, was] = [costOf(a), held[a]];
      held[a] = { ...was, colour: shades[Math.floor(random() * shades.length)] };
      if (!keep(costOf(a) - before)) held[a] = was;
      continue;
    }
    const group = groups.get(tiles[a].s);
    const b = group[Math.floor(random() * group.length)];
    if (a === b) continue;
    const before = costOf(a) + costOf(b);
    [held[a], held[b]] = [held[b], held[a]];
    if (!keep(costOf(a) + costOf(b) - before)) [held[a], held[b]] = [held[b], held[a]];
  }
  let clashes = 0;
  let twins = 0;
  near.forEach((list, i) => list.forEach((j) => {
    if (j < i) return;
    if (held[i].colour === held[j].colour) clashes++;
    if (held[i].unit.mark === held[j].unit.mark) twins++;
  }));
  return { tiles: tiles.map((t, i) => ({ x: t.x, y: t.y, s: t.s, ...held[i].unit, colour: held[i].colour })), clashes, twins };
}
