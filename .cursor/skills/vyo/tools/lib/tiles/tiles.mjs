// A tiles poster in Node: the object packed with one tile per unit and lettered with source, drawn as one SVG. Sketch,
// render and every check read the same layout, computed once per spec.
import { MARKS } from "./marks.mjs";
import { colourTiles, folderColours } from "./colour.mjs";
import { rasterise, rowsOf } from "./object.mjs";
import { FEW, WORK, mixes, packings } from "./pack.mjs";
import { layPassage } from "./passage.mjs";
import { textWidth } from "./type.mjs";
import { COLUMNS, GROUNDS, INK, LETTER, PAGE, SPAN, TYPE, inksOf } from "./theme.mjs";
import { TilesFailure } from "./util.mjs";

const IDEAL = 5; // mean cells per tile
const area = (o) => o.tiles.size;

/** Grids that can hold the tiles, the best fit first, unless the spec names one. */
function grids(object, count, seed) {
  const options = (object.columns ? [object.columns] : COLUMNS).map((columns) => rasterise({ ...object, dissolve: 0 }, columns, seed));
  const usable = options.filter((o) => count <= FEW ? area(o) >= count : mixes(count, area(o)).length);
  if (!usable.length) throw new TilesFailure(noRoom(options, count, object));
  // A handful can only fill a coarse grid.
  const off = (o) => (count <= FEW ? area(o) : Math.abs(Math.log(area(o) / count / IDEAL)));
  return usable.sort((a, b) => off(a) - off(b));
}

const finest = (options) => options.reduce((a, b) => (b.columns > a.columns ? b : a));
function noRoom(options, count, object) {
  const most = finest(options);
  const where = `${area(most)} cells at ${most.columns} columns`;
  if (area(most) < count) {
    const grow = Math.ceil(((count * 2.5) / Math.max(1, area(most))) * 10) / 10;
    return `${count} tiles do not fit: the tile area is ${where}, and a tile needs at least one. ${object.columns && object.columns < 54 ? "Raise object.columns up to 54, or make" : "Make"} the tile area about ${grow} times larger by moving the split between text and tiles, or compose with a unit that gives fewer tiles`;
  }
  return `${tilesWord(count)} cannot fill the tile area exactly: it is ${where}. Make the tile area smaller, or set object.columns to a smaller number`;
}

const tilesWord = (n) => `${n} tile${n === 1 ? "" : "s"}`;
/** So few squares only fill a plain shape, so say which. */
function fewer(count) {
  const shape = count === 1 || count === 4 ? "one square" : count < 6 ? `a rectangle ${count} times as wide as it is tall` : "one plain square, 24 by 24 units say";
  return `So few squares only fill a plain shape: draw the tile area as ${shape}, or compose with ${count === 1 ? "--unit line" : "--unit function or --unit line"} for more tiles`;
}

const cache = new WeakMap();
/** The layout, or the failure that says what to change. Same spec object, same answer, no second solve. */
export function tilesOf(spec, facts) {
  let hit = cache.get(spec);
  if (!hit || hit.data !== facts.tiles) {
    hit = { data: facts.tiles };
    try {
      hit.layout = solve(spec, facts.tiles);
    } catch (e) {
      if (!(e instanceof TilesFailure)) throw e;
      hit.error = e;
    }
    cache.set(spec, hit);
  }
  if (hit.error) throw hit.error;
  return hit.layout;
}

function solve(spec, data) {
  const { object, passage } = spec.figure.regions[0];
  const { units } = data;
  const count = units.length;
  const palette = inksOf(spec.palette, spec.ground);
  const seed = spec.seed ?? 1;
  const clean = grids(object, count, seed);
  const work = { left: WORK };
  // Colour a few packings and keep the one with the fewest twins and one-cell tiles. A project with few folders gets
  // more shades before a grid that fits it less well; a new seed comes last.
  let best = null;
  let packed = false;
  let left = 100; // colourings, a few seconds of them
  for (let turn = 0; turn < 2 && best?.clashes !== 0; turn++) {
    const at = seed + turn * 101;
    // A calmer seam leaves fewer single tiles to place, so a clean one is the second choice on each grid.
    const starts = clean.flatMap((grid) => (object.dissolve ? [rasterise(object, grid.columns, at), grid] : [grid]));
    for (const grid of starts) {
      const options = [...packings(grid.tiles, count, at, work)];
      if (options.length) packed = true;
      for (let extra = 0; extra < 3 && options.length && left > 0 && best?.clashes !== 0; extra++) {
        const colours = folderColours(units, palette, extra);
        left -= options.length;
        options.forEach((tiles, tried) => {
          const result = { ...colourTiles(tiles, units, colours, at + tried), grid };
          result.score = result.clashes * 1000 + result.twins * 2 + result.tiles.filter((t) => t.s === 1).length;
          if (!best || result.score < best.score) best = result;
        });
      }
      if (best?.clashes === 0) break;
    }
  }
  if (!packed) {
    const most = finest(clean);
    const each = area(most) / count;
    throw new TilesFailure(`no way was found to fill the tile area with exactly ${tilesWord(count)}: it is ${area(most)} cells at ${most.columns} columns. ${count <= FEW ? fewer(count) : `Give it straighter edges and fewer thin points, ${each < 2.5 ? "make it larger, " : each > 14 ? "make it smaller, " : ""}or set seed to another number`}`);
  }
  if (best.clashes) throw new TilesFailure(`${best.clashes} pair${best.clashes === 1 ? "" : "s"} of touching tiles share a colour; add colours to palette, or set seed to another number`);
  const { grid, tiles, twins } = best;
  const letters = layPassage(data.passage.text, grid, passage, seed + 11);
  const cell = SPAN / grid.columns;
  return { count, tiles, letters, grid, rows: rowsOf(grid.columns), cell, twins, ink: palette.slice(0, 4), ground: GROUNDS[spec.ground], words: wordsOf(spec, count) };
}

/** The words as they print, and the largest name that leaves the caption and the headline's last line alone. */
export function wordsOf(spec, count) {
  const caption = spec.figure.texts[0].text.replaceAll("{count}", String(count));
  const { head, foot, gap, track } = TYPE;
  const right = PAGE.width - PAGE.margin;
  // One line sits where the second would, so the words keep their distance from the name.
  const lines = spec.headline.map((text, i) => ({ text, y: head.y + (i + 2 - spec.headline.length) * head.lead, w: textWidth(text, head.size, track) }));
  const captionEnd = PAGE.margin + caption.length * TYPE.caption * 0.6;
  let size = TYPE.name[0];
  let clash = null;
  for (; size >= TYPE.name[1]; size -= 1.5) {
    const left = right - textWidth(spec.product.name, size, track);
    const under = foot - size * 0.76 > lines.at(-1).y + head.size * 0.22;
    clash = left < captionEnd + gap ? "caption" : !under && left < PAGE.margin + lines.at(-1).w + gap ? "headline" : null;
    if (!clash) break;
  }
  return { lines, caption, name: { text: spec.product.name, size: Math.max(size, TYPE.name[1]) }, clash };
}

// XML 1.0 has no way to write most control characters, and a direction mark could reorder the words around it.
const UNPRINTABLE = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufffe\uffff]/g;
export const esc = (s) => String(s).toWellFormed().replace(UNPRINTABLE, " ").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
const num = (n) => String(Math.round(n * 1000) / 1000);
const mark = (ch, x, y, size, fill) => `<path transform="translate(${num(x)} ${num(y)}) scale(${num(size / 24)})" d="${MARKS[ch]}" fill="${fill}"/>`;

/** What the poster shows, for someone who cannot see it. */
const describe = (spec, layout) => `${spec.figure.regions[0].object.note} ${layout.words.caption}`;

/** The poster as one SVG that opens by itself. `faces` is the CSS that embeds its two fonts. */
export function tilesSvg(spec, layout, faces) {
  const { letters, tiles, cell, rows, ink, ground, words } = layout;
  const X = (x) => PAGE.margin + x * cell;
  const Y = (y) => PAGE.foot - (rows - y) * cell;
  const boxes = letters.filter((l) => l.inked).map((l) => `<rect x="${num(X(l.x))}" y="${num(Y(l.y))}" width="${num(cell)}" height="${num(cell)}"/>`).join("");
  const glyphs = letters.map((l) => {
    if (l.ch === " ") return "";
    if (l.solid) return mark(l.ch, X(l.x), Y(l.y), cell, l.tint === null ? ground : ink[Math.floor(l.tint * ink.length)]);
    return `<text x="${num(X(l.x) + cell / 2)}" y="${num(Y(l.y) + cell * 0.68)}" fill="${l.inked ? ground : INK}">${esc(l.ch)}</text>`;
  }).join("");
  const art = tiles.map((t) => `<g data-tile="${t.s}"><title>${esc(t.path)}, ${t.lines}</title><rect x="${num(X(t.x))}" y="${num(Y(t.y))}" width="${num(t.s * cell)}" height="${num(t.s * cell)}" fill="${t.colour}" shape-rendering="crispEdges"/>${mark(t.mark, X(t.x), Y(t.y), t.s * cell, INK)}</g>`).join("\n");
  const head = words.lines.map((l, i) => `<text class="head" data-block="headline ${i + 1}" data-role="headline" x="${PAGE.margin}" y="${l.y}" font-size="${TYPE.head.size}">${esc(l.text)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}" width="${PAGE.width}" height="${PAGE.height}" role="img" aria-labelledby="vyo-title vyo-desc">
<title id="vyo-title">${esc(`${spec.product.name}. ${spec.headline.join(" ")}`)}</title><desc id="vyo-desc">${esc(describe(spec, layout))}</desc>
<style>${faces}
.head{font-family:"Inter Display";font-weight:600;letter-spacing:${TYPE.track}em}.mono{font-family:"Commit Mono";font-variant-ligatures:none}</style>
<rect width="${PAGE.width}" height="${PAGE.height}" fill="${ground}"/>
<g fill="${INK}" shape-rendering="crispEdges">${boxes}</g><g class="mono" font-size="${num(cell * LETTER)}" text-anchor="middle" aria-hidden="true">${glyphs}</g>
${art}
<g fill="${INK}">${head}<text class="mono" data-block="caption" data-role="caption" x="${PAGE.margin}" y="${TYPE.foot}" font-size="${TYPE.caption}">${esc(words.caption)}</text><text class="head" data-block="name" data-role="name" x="${PAGE.width - PAGE.margin}" y="${TYPE.foot}" font-size="${num(words.name.size)}" text-anchor="end">${esc(words.name.text)}</text></g>
</svg>`;
}
