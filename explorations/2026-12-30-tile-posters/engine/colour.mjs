// Gives every tile a file and every folder a colour, with no two touching tiles alike.
import { rng } from "./util.mjs";

const sizeOf = (folder, files) => files.filter((f) => f.folder === folder).length;

// One colour per folder, biggest folder first. When folders outnumber colours, the least used
// colour repeats. A folder with over a third of the files gets a second shade, or it could not
// avoid touching itself.
export function folderColours(files, palette) {
  const folders = [...new Set(files.map((f) => f.folder))].sort((a, b) => sizeOf(b, files) - sizeOf(a, files) || (a < b ? -1 : 1));
  const used = new Map(palette.map((c) => [c, 0]));
  const map = {};
  const take = (n) => {
    const colour = palette.reduce((a, b) => (used.get(b) < used.get(a) ? b : a));
    used.set(colour, used.get(colour) + n);
    return colour;
  };
  for (const folder of folders) {
    const n = sizeOf(folder, files);
    const shades = n > files.length * 0.34 ? 2 : 1;
    map[folder] = Array.from({ length: shades }, () => take(n / shades));
  }
  return map;
}

export function colourTiles(tiles, files, colours, seed, turns = 260000) {
  const random = rng(seed);
  const owner = new Map();
  tiles.forEach((t, i) => { for (let y = 0; y < t.s; y++) for (let x = 0; x < t.s; x++) owner.set((t.y + y + 9) * 99 + t.x + x + 9, i); });
  const near = tiles.map((t, i) => {
    const found = new Set();
    for (let k = -1; k <= t.s; k++) for (const [x, y] of [[k, -1], [k, t.s], [-1, k], [t.s, k]]) {
      if ((x < 0 || x >= t.s) && (y < 0 || y >= t.s)) continue;
      const o = owner.get((t.y + y + 9) * 99 + t.x + x + 9);
      if (o !== undefined && o !== i) found.add(o);
    }
    return [...found];
  });
  const slots = [...tiles.keys()].sort((a, b) => tiles[b].s - tiles[a].s);
  const ranked = [...files].sort((a, b) => b.lines - a.lines || (a.file < b.file ? -1 : 1));
  const held = [];
  slots.forEach((slot, i) => (held[slot] = { file: ranked[i], colour: colours[ranked[i].folder][0] }));
  const groups = Map.groupBy(slots, (i) => tiles[i].s);
  const costOf = (i) => near[i].reduce((n, j) => n + (held[i].colour === held[j].colour ? 5 : 0) + (held[i].file.mark === held[j].file.mark ? 0.5 : 0), 0);
  for (let n = 0; n < turns; n++) {
    const heat = 2.2 * (1 - n / turns) ** 1.5 + 0.1;
    const keep = (change) => change <= 0 || random() < Math.exp(-change / heat);
    const a = slots[Math.floor(random() * slots.length)];
    const shades = colours[held[a].file.folder];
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
    if (held[i].file.mark === held[j].file.mark) twins++;
  }));
  return { tiles: tiles.map((t, i) => ({ ...t, ...held[i].file, colour: held[i].colour })), clashes, twins };
}
