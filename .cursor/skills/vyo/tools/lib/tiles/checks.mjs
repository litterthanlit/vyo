// What a tiles poster must be, judged on the saved data and the layout before a browser opens, then on the page.
import { secretAt } from "./secrets.mjs";
import { objectStats } from "./page.mjs";
import { tilesOf, wordsOf } from "./tiles.mjs";
import { BRAND, PAGE, TYPE, UNITS } from "./theme.mjs";
import { TilesFailure, key, sum, touching } from "./util.mjs";

const RETRY = "run vyo compose again with --keep to read the source again";
const ENGINE = "this is an engine fault: set seed to another number and report it";
const pct = (n) => `${Math.round(n * 100)}%`;
const px = Math.round;

/** The layout, or null when `tiles-fit` has already said why there is none. */
function layoutOf({ spec, facts }) {
  try {
    return tilesOf(spec, facts);
  } catch (e) {
    if (e instanceof TilesFailure) return null;
    throw e;
  }
}

/** The data file still tells the truth about the scan, and the spec still matches it. */
export function dataFindings({ spec, facts }) {
  const data = facts.tiles;
  const region = spec.figure.regions[0];
  const out = [];
  if (data.facts !== spec.facts) out.push(`the data file was made from scan ${data.facts} but the spec names ${spec.facts}; ${RETRY}`);
  if (data.unit !== region.unit) out.push(`the spec counts ${UNITS[region.unit].noun}s but the data file holds ${UNITS[data.unit].noun}s; set unit to "${data.unit}", or run vyo compose again with --keep --unit ${region.unit}`);
  if (data.passage.file !== region.passage.file) out.push(`the passage is from ${region.passage.file} but the data file holds ${data.passage.file}; run vyo compose again with --keep --passage ${region.passage.file}`);
  if (secretAt(data.passage.text) >= 0) out.push("the saved passage holds something that looks like a password or a key; run vyo compose again with --keep --passage <another file>");
  if (new Set(data.units.map((u) => u.path)).size !== data.units.length) out.push(`a ${UNITS[data.unit].noun} is listed twice in the data file; ${RETRY}`);
  const caption = spec.figure.texts[0].text;
  if (data.unit === "group" && !caption.includes(`up to ${data.per} ${data.of}s`)) out.push(`the caption must say what a group is: "{count} groups of up to ${data.per} ${data.of}s"`);
  if (facts.dataOnly) return out;
  // The facts file is here, so the counts can be held against the scan itself.
  const files = Object.entries(facts.files);
  const lines = sum(files.map(([, f]) => f.loc));
  if (data.files !== files.length || data.lines !== lines) out.push(`the data file counts ${data.files} files and ${data.lines} lines but the scan has ${files.length} and ${lines}; ${RETRY}`);
  if (data.unit === "file") {
    const held = new Map(data.units.map((u) => [u.path, u.lines]));
    const odd = files.filter(([f, { loc }]) => held.get(f) !== loc).map(([f]) => f);
    if (odd.length || held.size !== files.length) out.push(`${held.size} tiles for the scan's ${files.length} files${odd.length ? `, and ${odd[0]} does not match` : ""}; ${RETRY}`);
  } else if (data.unit === "folder" && sum(data.units.map((u) => u.lines)) !== lines) out.push(`the folders hold ${sum(data.units.map((u) => u.lines))} lines but the scan has ${lines}; ${RETRY}`);
  return out;
}

export function fitFindings(input) {
  try {
    tilesOf(input.spec, input.facts);
    return [];
  } catch (e) {
    if (e instanceof TilesFailure) return [e.message];
    throw e;
  }
}

/** The promise the caption makes, proved on the layout: one tile each, a bigger tile for more lines, nothing else. */
export function exactFindings(input) {
  const layout = layoutOf(input);
  if (!layout) return [];
  const { tiles, grid, letters } = layout;
  const { units } = input.facts.tiles;
  const out = new Set();
  const say = (m) => out.add(`${m}; ${ENGINE}`);
  if (tiles.length !== units.length || new Set(tiles.map((t) => t.path)).size !== units.length) say(`${tiles.length} tiles for ${units.length} ${UNITS[input.facts.tiles.unit].noun}s`);
  const seen = new Set();
  for (const t of tiles) for (let j = 0; j < t.s; j++) for (let i = 0; i < t.s; i++) {
    const k = key(t.x + i, t.y + j);
    if (seen.has(k)) say(`two tiles overlap at ${k}`);
    if (!grid.tiles.has(k)) say(`a tile leaves the object at ${k}`);
    seen.add(k);
  }
  if (seen.size < grid.tiles.size) say(`${grid.tiles.size - seen.size} cells of the object have no tile`);
  if (letters.length !== grid.text.size || letters.some((l) => grid.tiles.has(key(l.x, l.y)))) say("the letters do not fill their own cells");
  tiles.forEach((t, i) => tiles.slice(i + 1).forEach((u) => { if (t.colour === u.colour && touching(t, u)) say(`the tiles for ${t.path} and ${u.path} touch in one colour`); }));
  const ordered = [...tiles].sort((a, b) => a.lines - b.lines || a.s - b.s);
  if (ordered.some((t, i) => i && t.s < ordered[i - 1].s && t.lines > ordered[i - 1].lines)) say("a bigger tile holds fewer lines");
  return [...out];
}

export function typeFindings({ spec, facts }) {
  const words = wordsOf(spec, facts.tiles.units.length);
  const room = PAGE.width - 2 * PAGE.margin;
  return [
    ...words.lines.filter((l) => l.w > room).map((l) => `the headline line "${l.text}" is about ${px(l.w)}px wide and the sheet has ${room}px between its margins; move a word to the other line or use shorter ones`),
    ...(words.clash ? [`the name "${spec.product.name}" has no room beside the ${words.clash}, even at its smallest; shorten the ${words.clash === "caption" ? "caption" : "headline's last line"}, or the name`] : []),
  ];
}

/** Advice on the drawing: a small, thin or lopsided object still renders, but does not read across a room. */
export function objectFindings(input) {
  const s = objectStats(input.spec.figure.regions[0].object);
  const out = [];
  if (s.past > 1.5) out.push(`the object runs ${s.past.toFixed(1)} units past the field and is cut there; keep it inside x 0 to 36 and y 0 to 40`);
  if (s.top < 1) out.push("the object touches the top of the sheet; start it at y 2 or lower");
  if (s.width < 24 && s.height < 28) out.push(`the object is ${px(s.width)} by ${px(s.height)} units on a field of 36 by 40; make it at least 24 wide or 28 tall so it reads as the picture`);
  if (s.share < 0.22) out.push(`the object covers ${pct(s.share)} of its field; draw it fatter, 22% or more, so it holds together at thumbnail size`);
  const part = s.tiles / (s.text + s.tiles || 1);
  if (part < 0.25 || part > 0.85) out.push(`${pct(part)} of the object is tiles; between 25% and 85% shows both the code and what it turns into`);
  const layout = layoutOf(input);
  if (layout && layout.count > 12) {
    const ones = layout.tiles.filter((t) => t.s === 1).length / layout.count;
    if (ones > 0.6) out.push(`${pct(ones)} of the tiles are one cell, which reads as confetti; give tiles more of the object, or lower dissolve`);
  }
  return out;
}

/** The same promises measured on the page the reader gets. `page.tiles` is what inspect found, in CSS px. */
export function drawnFindings({ spec, facts, page }) {
  const layout = layoutOf({ spec, facts });
  if (!layout || !page.tiles) return ["the page drew no tiles; render again, and report it if this stays"];
  const out = [];
  const { sheet, tiles } = page;
  const ratio = PAGE.width / sheet.width;
  if (tiles.length !== layout.count) out.push(`the page shows ${tiles.length} tiles; the caption says ${layout.count}`);
  if (page.inkedLetters !== layout.letters.filter((l) => l.ch !== " " && !l.solid).length) out.push("letters of the passage are missing from the page");
  const hit = (a, b, gap = 0) => a.left < b.right - 0.6 + gap && b.left < a.right - 0.6 + gap && a.top < b.bottom - 0.6 && b.top < a.bottom - 0.6;
  tiles.forEach((a, i) => tiles.slice(i + 1).forEach((b) => { if (hit(a.rect, b.rect)) out.push(`two tiles overlap near ${px(a.rect.left)},${px(a.rect.top)}`); }));
  if (page.fills.some((f) => f.toLowerCase() === BRAND)) out.push(`the page uses ${BRAND}, Vyo's own orange`);

  const margin = PAGE.margin / ratio;
  const blocks = page.blocks.map((b) => {
    // The font's box is taller than its letters: judge the ink, from the capitals' top to the tails' foot.
    const size = (b.name === "caption" ? TYPE.caption : b.name === "name" ? layout.words.name.size : TYPE.head.size) / ratio;
    const base = (b.role === "headline" ? layout.words.lines[Number(b.name.split(" ")[1]) - 1].y : TYPE.foot) / ratio + sheet.top;
    return { ...b, rect: { ...b.rect, top: base - size * 0.76, bottom: base + size * 0.22 } };
  });
  if (blocks.length !== layout.words.lines.length + 2) out.push(`the page shows ${blocks.length} lines of type; it needs ${layout.words.lines.length + 2}`);
  const art = page.artBottom;
  for (const b of blocks) {
    if (b.rect.left < sheet.left + margin - 2 || b.rect.right > sheet.right - margin + 2 || b.rect.bottom > sheet.bottom - margin * 0.6) out.push(`the ${b.name} leaves the margins (${px(b.rect.left)} to ${px(b.rect.right)} of ${px(sheet.width)}px); shorten it`);
    if (b.rect.top < art) out.push(`the ${b.name} meets the art`);
  }
  blocks.forEach((a, i) => blocks.slice(i + 1).forEach((b) => { if (hit(a.rect, b.rect, 12)) out.push(`the ${a.name} and the ${b.name} touch; shorten one of them`); }));
  return out;
}
