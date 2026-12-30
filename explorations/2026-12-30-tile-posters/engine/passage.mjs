// Lays one consecutive passage of source through the text cells.
import { SHAPES } from "./shapes.mjs";
import { assert, key, rng } from "./util.mjs";

// Rows are read top to bottom, but where the region splits in two (the legs of a padlock) each
// strand is read to its end before the next begins, so words never jump a gap.
function readingOrder(region, loose) {
  const rows = new Map();
  for (const c of [...region.values(), ...loose]) rows.set(c.y, [...(rows.get(c.y) ?? []), c]);
  const strands = [];
  let above = [];
  for (const y of [...rows.keys()].sort((a, b) => a - b)) {
    const runs = [];
    for (const c of rows.get(y).sort((a, b) => a.x - b.x)) {
      if (runs.length && runs.at(-1).at(-1).x === c.x - 1) runs.at(-1).push(c);
      else runs.push([c]);
    }
    const meets = (a, b) => a.at(-1).y === b[0].y - 1 && a[0].x <= b.at(-1).x && b[0].x <= a.at(-1).x;
    const next = runs.map((run) => {
      const over = above.filter((a) => meets(a.run, run));
      const alone = over.length === 1 && runs.filter((r) => meets(over[0].run, r)).length === 1;
      const strand = alone ? over[0].strand : [];
      if (!alone) strands.push(strand);
      strand.push(...run);
      return { run, strand };
    });
    above = next;
  }
  return strands.flat().filter((c) => region.has(key(c.x, c.y)));
}

export function layPassage(text, { text: region, tiles }, { from, open = 0, swell = 4.5 }, seed) {
  const random = rng(seed);
  const cells = readingOrder(region, [...tiles.values()].filter((c) => c.loose));
  const start = from ? text.indexOf(from) : 0;
  assert(start >= 0, `the passage "${from}" is in the source`);
  assert(start + cells.length <= text.length, `enough source text after "${from}" (${cells.length} characters needed)`);
  const far = Math.max(...cells.map((c) => c.turn));
  const outline = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !region.has(key(c.x + dx, c.y + dy)) && !tiles.has(key(c.x + dx, c.y + dy)));
  const letters = [];
  for (let i = 0; i < cells.length;) {
    // Whole words lose their black together, more often far from the seam, never on the outline:
    // the object keeps its edge.
    const word = text.slice(start + i).match(/^(\w+|\W)/)[0].length;
    const part = cells.slice(i, i + word);
    const chance = open * Math.max(0, (part[0].turn - 4) / Math.max(1, far - 4));
    const inked = random() >= chance || part.some(outline);
    part.forEach((cell, j) => {
      const ch = text[start + i + j];
      // Punctuation swells into solid shapes near the seam, white first and then coloured.
      const near = cell.turn + (random() - 0.5) * 2.5;
      const solid = inked && SHAPES[ch] !== undefined && near < swell * 1.6;
      letters.push({ x: cell.x, y: cell.y, ch, inked, solid, tint: solid && near < swell ? random() : null });
    });
    i += word;
  }
  return letters;
}
