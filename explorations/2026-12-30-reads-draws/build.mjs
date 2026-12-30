// "Reads the repo. Draws the poster." One V on one square grid.
// node build.mjs [poster] [wide]   writes out/<name>.svg, .html and .png
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../.cursor/skills/vyo/tools/lib/browser.mjs";
import { SHAPES } from "./shapes.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.resolve(HERE, "../../.cursor/skills/vyo/fonts");
const OUT = path.join(HERE, "out");
const DATA = JSON.parse(fs.readFileSync(path.join(HERE, "data.json"), "utf8"));

const PAPER = "#f3f1ea";
const INK = "#0b0b0c";
const DOT = "#ff6a2b";
const FOLDERS = {
  "tools/lib": "#35b47c", // pine
  "tools/lib/scan": "#3b82f6", // abyss
  "tools/lib/fields": "#f5a9cb", // pink
  "tools/lib/luminous": "#e03c4e", // crimson
  "tools/lib/luminous/treatments": "#b9a5f3", // lilac
  "tools/lib/plates": "#f3c843", // straw
  tools: "#2350f0", // cobalt
  "examples/posters": "#e4dcc6", // bone
  ".": "#a5dfcb", // mint
};

// All measures are grid cells. `step` is [cells moved, rows taken]; `sizes` is how many 4 and 3-cell tiles;
// the rest follow from the area. `late` is how far, and how often, letters hang on past the seam. `ink` is how solid
// the text starts at the top.
const FORMATS = {
  poster: {
    width: 2160, height: 2700, cell: 54,
    x0: 2, span: 36, arm: 10, bottom: 40, step: [1, 3], sizes: [6, 12], late: [2, 0.3], ink: 0.62,
    margin: 2, seed: 7091,
    head: { x: 2, y: 43.5, size: 2.25, lead: 2.5 },
    caption: { x: 2, y: 48, size: 0.48 },
    word: { right: 38, y: 48, size: 2.25 },
  },
  wide: {
    width: 2400, height: 1200, cell: 39,
    x0: 16, span: 43, arm: 13, bottom: 29, step: [1, 2], sizes: [5, 9], seed: 61096, late: [2, 0.3], ink: 0.74,
    margin: 2,
    head: { x: 2, y: 24.1, size: 2.4, lead: 2.6 },
    caption: { x: 2, y: 29, size: 0.5 },
    word: { x: 2, y: 4.5, size: 2.4 },
  },
};

const assert = (ok, message) => {
  if (!ok) throw new Error(`Check failed: ${message}`);
};
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (list, random) => {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
};
const key = (x, y) => `${x},${y}`;

// The V: two mirrored strokes that meet at the foot. `turn` is each cell's distance
// from the seam, in cells: negative is text, positive is tiles.
function letter(f, random) {
  const text = new Map();
  const tiles = new Map();
  const centre = f.x0 + f.span / 2;
  for (let y = -1; y < f.bottom; y++) {
    const shift = Math.floor(((y + 1) * f.step[0]) / f.step[1]);
    const l = f.x0 + shift;
    const r = f.x0 + f.span - shift;
    for (let x = l; x < r; x++) {
      const inLeft = x < l + f.arm;
      const inRight = x >= r - f.arm;
      if (!inLeft && !inRight) continue;
      const turn = x + 0.5 - centre;
      const loose = random();
      // The seam dissolves: single tiles break out early, single letters hang on late.
      const early = turn < 0 && turn > -5 && inRight && loose < 0.55 + turn * 0.1;
      const [reach, chance] = f.late;
      const late = turn > 0 && turn < reach && inLeft && loose < chance - turn * 0.1;
      (((turn > 0 && !late) || early) ? tiles : text).set(key(x, y), { x, y, turn, early });
    }
  }
  return { text, tiles, centre };
}

const fits = (free, x, y, s) => {
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!free.has(key(x + i, y + j))) return false;
  return true;
};
const take = (free, x, y, s) => {
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) free.delete(key(x + i, y + j));
};

// How many cells around a square are already taken or outside the stroke.
const contact = (free, { x, y }, s) => {
  let n = 0;
  for (let i = 0; i < s; i++) for (const k of [key(x + i, y - 1), key(x + i, y + s), key(x - 1, y + i), key(x + s, y + i)]) if (!free.has(k)) n++;
  return n;
};
// Fill the right stroke with exactly `count` squares.
function pack(f, cells, count, random) {
  const free = new Map(cells);
  const placed = [];
  const spots = [...cells.values()].filter((c) => c.turn > 1);
  const crotch = ((f.span / 2 - f.arm) * f.step[1]) / f.step[0];
  const spread = (size, wanted, gap, floor) => {
    // Even slots along the stroke, foot to top, with a random place inside each slot.
    for (let n = 0; n < wanted; n++) {
      const lo = floor - ((n + 1) * (floor + 1)) / wanted;
      const hi = floor - (n * (floor + 1)) / wanted;
      let pick = null;
      let bestScore = -1;
      for (const c of spots) {
        if (c.turn < (size === 4 ? 2 : 3) || c.y < Math.floor(lo) - 2 || c.y > hi + 1 || !fits(free, c.x, c.y, size)) continue;
        // Far from tiles of the same size, tight against anything else.
        const apart = Math.min(gap, ...placed.filter((p) => p.s === size).map((p) => Math.hypot(p.x - c.x, p.y - c.y)));
        const score = apart * 1.5 + contact(free, c, size) * 0.5 + random() * 2;
        if (score > bestScore) [pick, bestScore] = [c, score];
      }
      if (!pick) return false;
      take(free, pick.x, pick.y, size);
      placed.push({ x: pick.x, y: pick.y, s: size });
    }
    return true;
  };
  if (!spread(4, f.sizes[0], 5, crotch - 1)) return null;
  if (!spread(3, f.sizes[1], 3.2, f.bottom - 6)) return null;
  const twos = (placed.length + free.size - count) / 3;
  if (!Number.isInteger(twos) || twos < 0) return null;
  let left = twos;
  // Prefer twos that sit against something already placed, so ones are not trapped in clumps.
  const order = shuffle([...free.values()], random);
  while (left > 0) {
    let best = null;
    let bestScore = -1;
    for (const c of order) {
      if (!fits(free, c.x, c.y, 2)) continue;
      const score = contact(free, c, 2) + random() * 0.8 + (c.y < 0 ? 9 : 0) - (c.turn < 2 ? 2.5 : 0);
      if (score > bestScore) [best, bestScore] = [c, score];
    }
    if (!best) return null;
    take(free, best.x, best.y, 2);
    placed.push({ x: best.x, y: best.y, s: 2 });
    left--;
  }
  for (const c of free.values()) {
    if (c.y < 0) return null; // a one-cell tile above the edge would never be seen
    placed.push({ x: c.x, y: c.y, s: 1 });
  }
  return placed.length === count ? placed : null;
}

const touching = (a, b) =>
  ((a.x + a.s === b.x || b.x + b.s === a.x) && a.y < b.y + b.s && b.y < a.y + a.s) ||
  ((a.y + a.s === b.y || b.y + b.s === a.y) && a.x < b.x + b.s && b.x < a.x + a.s);

// Bigger files take bigger tiles. Then swap files inside one size, and slide tiles past
// one-cell tiles, until no colours touch.
function assign(tiles, files, random) {
  const W = 80;
  const at = (x, y) => (y + 2) * W + x + 1;
  const owner = new Int16Array(W * 60).fill(-1);
  const put = (i) => {
    const t = tiles[i];
    for (let y = 0; y < t.s; y++) for (let x = 0; x < t.s; x++) owner[at(t.x + x, t.y + y)] = i;
  };
  tiles.forEach((_, i) => put(i));
  const near = (i) => {
    const { x, y, s } = tiles[i];
    const found = new Set();
    for (let k = 0; k < s; k++) for (const o of [at(x + k, y - 1), at(x + k, y + s), at(x - 1, y + k), at(x + s, y + k)]) if (owner[o] >= 0) found.add(owner[o]);
    return found;
  };
  const ranked = [...files].sort((a, b) => b.loc - a.loc || (a.file < b.file ? -1 : 1));
  const held = [];
  const groups = [4, 3, 2, 1].map((s) => [...tiles.keys()].filter((i) => tiles[i].s === s));
  groups.flat().forEach((slot, i) => (held[slot] = ranked[i]));
  const colour = (i) => FOLDERS[held[i].folder];
  // Cost of a set of tiles, counting each touching pair once.
  const cost = (set) => {
    let n = 0;
    for (const i of set) for (const j of near(i)) {
      if (set.has(j) && j < i) continue;
      n += (colour(i) === colour(j) ? 5 : 0) + (held[i].mark === held[j].mark ? 0.4 : 0);
    }
    return n;
  };
  const movers = groups.slice(0, 3).flat();
  const turns = 600000;
  for (let n = 0; n < turns; n++) {
    const heat = 2.2 * (1 - n / turns) ** 1.5 + 0.12;
    const keep = (change) => change <= 0 || random() < Math.exp(-change / heat);
    if (random() < 0.3) {
      const i = movers[Math.floor(random() * movers.length)];
      const t = tiles[i];
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(random() * 4)];
      const ones = [];
      for (let k = 0; k < t.s; k++) {
        const o = owner[dx ? at(dx > 0 ? t.x + t.s : t.x - 1, t.y + k) : at(t.x + k, dy > 0 ? t.y + t.s : t.y - 1)];
        if (o < 0 || tiles[o].s !== 1) break;
        ones.push(o);
      }
      if (ones.length < t.s || (dy > 0 && t.y < 0) || t.y + dy < -1) continue;
      const set = new Set([i, ...ones]);
      const slide = (sx, sy) => {
        tiles[i] = { ...tiles[i], x: tiles[i].x + sx, y: tiles[i].y + sy };
        for (const o of ones) tiles[o] = { ...tiles[o], x: tiles[o].x - sx * t.s, y: tiles[o].y - sy * t.s };
        for (const o of set) put(o);
      };
      const before = cost(set);
      slide(dx, dy);
      if (!keep(cost(set) - before)) slide(-dx, -dy);
      continue;
    }
    let g = random() * tiles.length;
    const group = groups.find((list) => (g -= list.length) < 0) ?? groups[3];
    const a = group[Math.floor(random() * group.length)];
    const b = group[Math.floor(random() * group.length)];
    if (a === b || (colour(a) === colour(b) && held[a].mark === held[b].mark)) continue;
    const set = new Set([a, b]);
    const before = cost(set);
    [held[a], held[b]] = [held[b], held[a]];
    if (!keep(cost(set) - before)) [held[a], held[b]] = [held[b], held[a]];
  }
  let clashes = 0;
  let twins = 0;
  tiles.forEach((_, i) => near(i).forEach((j) => {
    if (colour(i) === colour(j)) clashes++;
    if (held[i].mark === held[j].mark) twins++;
  }));
  return { tiles: tiles.map((t, i) => ({ ...t, ...held[i], colour: colour(i) })), clashes: clashes / 2, twins: twins / 2 };
}

function solve(name, f) {
  let best = null;
  let packed = 0;
  let nearest = 1e9;
  // `seed` is a layout already found; SEARCH=<n> looks for the next one that works from seed n.
  const from = Number(process.env.SEARCH) || f.seed || 1;
  for (let seed = from; seed < from + 30000 && packed < 300 && !best; seed++) {
    const random = rng(seed * 7919);
    const v = letter(f, random);
    const tiles = pack(f, v.tiles, DATA.files.length, random);
    if (!tiles) continue;
    packed++;
    const result = assign(tiles, DATA.files, random);
    nearest = Math.min(nearest, result.clashes);
    if (process.env.SEARCH) console.log(`seed ${seed}: ${result.clashes} clashes`);
    if (result.clashes === 0 && (!best || result.twins < best.twins)) best = { ...result, text: v.text, slots: v.tiles, seed };
  }
  assert(best, `${name}: no layout without touching colours (${packed} packings, best had ${nearest} clashes)`);
  return best;
}

function verify(name, art) {
  const { tiles, slots } = art;
  assert(tiles.length === DATA.fileCount && new Set(tiles.map((t) => t.file)).size === DATA.fileCount, "one tile per file");
  const seen = new Set();
  for (const t of tiles) for (let j = 0; j < t.s; j++) for (let i = 0; i < t.s; i++) {
    const k = key(t.x + i, t.y + j);
    assert(!seen.has(k), `overlap at ${k}`);
    assert(slots.has(k), `tile outside the stroke at ${k}`);
    seen.add(k);
  }
  assert(seen.size === slots.size, "no holes in the stroke");
  tiles.forEach((t, i) => tiles.slice(i + 1).forEach((u) => assert(!touching(t, u) || t.colour !== u.colour, `${t.file} touches ${u.file}`)));
  const limits = [1, 2, 3, 4].map((s) => tiles.filter((t) => t.s === s).map((t) => t.loc));
  for (let i = 1; i < 4; i++) assert(Math.max(...limits[i - 1]) <= Math.min(...limits[i]), "bigger tile, more lines");
  assert(!tiles.some((t) => t.colour === DOT), "the orange belongs to the dot");
  console.log(`${name}: seed ${art.seed}, ${tiles.length} tiles, ${art.twins} touching pairs share a shape`);
  limits.forEach((l, i) => console.log(`  ${i + 1} cells: ${l.length} files, ${Math.min(...l)} to ${Math.max(...l)} lines`));
}

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const shape = (mark, x, y, size, fill) =>
  `<path transform="translate(${x} ${y}) scale(${size / 24})" d="${SHAPES[mark]}" fill="${fill}"/>`;

function drawText(f, art) {
  const c = f.cell;
  const random = rng(art.seed + 11);
  const cells = [...art.text.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  const palette = [...new Set(Object.values(FOLDERS))].slice(0, 4);
  // Start at the statement that puts the most punctuation where the letters turn into shapes.
  const turning = cells.flatMap((cell, i) => (cell.turn > -6 && cell.y > f.bottom * 0.5 ? [i] : []));
  let from = 0;
  let most = -1;
  for (const { index } of DATA.text.matchAll(/(?<=[;{}] )[a-z]/g)) {
    if (index + cells.length > DATA.text.length) break;
    const n = turning.filter((i) => SHAPES[DATA.text[index + i]]).length;
    if (n > most) [from, most] = [index, n];
  }
  assert(most >= 0, "enough source text for the stroke");
  let boxes = "";
  let glyphs = "";
  let word = 0;
  let inked = false;
  cells.forEach((cell, i) => {
    const ch = DATA.text[from + i];
    const kind = /\w/.test(ch) ? 1 : 2;
    if (kind !== word || kind === 2) {
      // Whole words ink together. The stroke is ragged at the top and solid by the middle.
      const depth = (cell.y + 1) / (f.bottom * 0.5);
      inked = random() < f.ink + (1.05 - f.ink) * depth;
      word = kind;
    }
    const [x, y] = [cell.x * c, cell.y * c];
    if (inked) boxes += `<rect x="${x}" y="${y}" width="${c}" height="${c}"/>`;
    if (ch === " ") return;
    const near = cell.turn + (random() - 0.5) * 2.5;
    if (SHAPES[ch] && inked && near > -7 && cell.y > f.bottom * 0.45) {
      glyphs += shape(ch, x, y, c, near > -4.4 ? palette[Math.floor(random() * palette.length)] : PAPER);
      return;
    }
    glyphs += `<text x="${x + c / 2}" y="${y + c * 0.68}" fill="${inked ? PAPER : INK}">${esc(ch)}</text>`;
  });
  return `<g fill="${INK}" shape-rendering="crispEdges">${boxes}</g><g class="mono" font-size="${c * 0.56}" text-anchor="middle">${glyphs}</g>`;
}

function draw(f, art) {
  const c = f.cell;
  const u = (n) => +(n * c).toFixed(2);
  const tiles = art.tiles.map((t) =>
    `<g><title>${esc(t.file)}, ${t.loc} lines</title><rect x="${t.x * c}" y="${t.y * c}" width="${t.s * c}" height="${t.s * c}" fill="${t.colour}" shape-rendering="crispEdges"/>${shape(t.mark, t.x * c, t.y * c, t.s * c, INK)}</g>`).join("");
  const { head, caption, word } = f;
  const font = (file) => fs.readFileSync(path.join(FONTS, file)).toString("base64");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f.width} ${f.height}" width="${f.width}" height="${f.height}">
<title>Vyo. Reads the repo. Draws the poster.</title>
<style>@font-face{font-family:"Vyo Display";font-weight:600;src:url(data:font/woff2;base64,${font("inter-display-600.woff2")}) format("woff2")}
@font-face{font-family:"Vyo Mono";src:url(data:font/otf;base64,${font("commit-400.otf")}) format("opentype")}
.head{font-family:"Vyo Display";font-weight:600;letter-spacing:-.022em}.mono{font-family:"Vyo Mono";font-variant-ligatures:none}</style>
<rect width="${f.width}" height="${f.height}" fill="${PAPER}"/>
${drawText(f, art)}
${tiles}
<g class="head type" fill="${INK}" font-size="${u(head.size)}"><text x="${u(head.x)}" y="${u(head.y)}">Reads the repo.</text><text x="${u(head.x)}" y="${u(head.y + head.lead)}">Draws the poster.</text></g>
${captionLines(f).map((line, i) => `<text class="mono type" x="${u(caption.x)}" y="${u(caption.y + i * caption.size * 1.6)}" font-size="${u(caption.size)}" fill="${INK}">${line}</text>`).join("")}
<g id="word"><text class="head type" x="${u(word.x)}" y="${u(word.y)}" font-size="${u(word.size)}" fill="${INK}">vyo</text><circle id="dot" r="${u(word.size * 0.085)}" cy="${u(word.y - word.size * 0.085)}" fill="${DOT}"/></g>
</svg>`;
}
const captionLines = (f) => f.caption.lines ?? [`${DATA.fileCount} files, one tile each. Bigger tile, more lines.`];

async function main() {
  const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(FORMATS);
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await launchChromium();
  try {
    for (const name of names) {
      const f = FORMATS[name];
      assert(f, `unknown format ${name}`);
      const art = solve(name, f);
      verify(name, art);
      const page = await browser.newPage({ viewport: { width: f.width, height: f.height } });
      const wrap = (svg) => `<!doctype html><html lang="en"><meta charset="utf-8"><title>Vyo</title><style>body{margin:0;background:${PAPER}}svg{display:block}</style>${svg}</html>\n`;
      await page.setContent(wrap(draw(f, art)));
      await page.evaluate(() => document.fonts.ready);
      // The dot needs the real width of "vyo", so it is set after the font loads and then baked in.
      const svg = await page.evaluate(({ right, gap }) => {
        const text = document.querySelector("#word text");
        const dot = document.querySelector("#dot");
        const r = +dot.getAttribute("r");
        const w = text.getComputedTextLength();
        if (right) text.setAttribute("x", (right - w - gap - 2 * r).toFixed(2));
        dot.setAttribute("cx", (+text.getAttribute("x") + w + gap + r).toFixed(2));
        return new XMLSerializer().serializeToString(document.querySelector("svg"));
      }, { right: f.word.right && f.word.right * f.cell, gap: f.word.size * f.cell * 0.03 });
      const boxes = await page.evaluate(() => [...document.querySelectorAll(".type, #dot")].map((el) => {
        const b = el.getBoundingClientRect();
        return [b.left, b.top, b.right, b.bottom];
      }));
      const m = f.margin * f.cell - 1;
      const inked = [...art.text.keys(), ...art.slots.keys()].map((k) => k.split(",").map((n) => n * f.cell));
      for (const [l, t, r, b] of boxes) {
        assert(l >= m && t >= m && r <= f.width - m && b <= f.height - m * 0.6, `text inside margins: ${[l, t, r, b]}`);
        assert(!inked.some(([x, y]) => x < r && x + f.cell > l && y < b && y + f.cell > t), "text clear of the V");
      }
      fs.writeFileSync(path.join(OUT, `${name}.svg`), `${svg}\n`);
      fs.writeFileSync(path.join(OUT, `${name}.html`), wrap(svg));
      await page.setContent(wrap(svg));
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({ path: path.join(OUT, `${name}.png`) });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
await main();
