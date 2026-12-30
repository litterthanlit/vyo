// Lays one passage of source through the text cells, one character to a cell.
import { MARKS } from "./marks.mjs";
import { TilesFailure, key, rng } from "./util.mjs";

// Rows are read top to bottom, but where the region splits in two (the legs of a padlock) each strand is read to its
// end before the next begins, so words never jump a gap.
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
    above = runs.map((run) => {
      const over = above.filter((a) => meets(a.run, run));
      const alone = over.length === 1 && runs.filter((r) => meets(over[0].run, r)).length === 1;
      const strand = alone ? over[0].strand : [];
      if (!alone) strands.push(strand);
      strand.push(...run);
      return { run, strand };
    });
  }
  return strands.flat().filter((c) => region.has(key(c.x, c.y)));
}

export function layPassage(text, { text: region, tiles }, { from, open = 0, swell = 4.5 }, seed) {
  const random = rng(seed);
  const cells = readingOrder(region, [...tiles.values()].filter((c) => c.loose));
  if (!cells.length) return [];
  const at = text.indexOf(from);
  if (at < 0) throw new TilesFailure(`the saved source has no "${from}"; run vyo compose again with --keep --passage <file> --start "<its first words>"`);
  const chars = [...text.slice(at)];
  if (chars.length < cells.length) throw new TilesFailure(`the object holds ${cells.length} letters but the saved source has ${chars.length} from "${from}" on; start nearer the beginning of the saved source, or run vyo compose again with --keep --passage <file> --start "<its first words>"`);
  const far = Math.max(...cells.map((c) => c.turn));
  const outline = (c) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => !region.has(key(c.x + dx, c.y + dy)) && !tiles.has(key(c.x + dx, c.y + dy)));
  const letters = [];
  for (let i = 0; i < cells.length;) {
    // Whole words lose their black together, more often far from the seam, never on the outline: the object keeps its edge.
    let word = 1;
    if (/\w/.test(chars[i])) while (i + word < chars.length && /\w/.test(chars[i + word])) word++;
    const part = cells.slice(i, i + word);
    const chance = open * Math.max(0, (part[0].turn - 4) / Math.max(1, far - 4));
    const inked = random() >= chance || part.some(outline);
    part.forEach((cell, j) => {
      const ch = chars[i + j];
      // Punctuation swells into solid shapes near the seam, white first and then coloured.
      const near = cell.turn + (random() - 0.5) * 2.5;
      const solid = inked && Object.hasOwn(MARKS, ch) && near < swell * 1.6;
      letters.push({ x: cell.x, y: cell.y, ch, inked, solid, tint: solid && near < swell ? random() : null });
    });
    i += word;
  }
  return letters;
}
