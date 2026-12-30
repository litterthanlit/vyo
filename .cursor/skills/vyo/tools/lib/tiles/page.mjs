// The poster's page, its loose SVG, and the browserless sketch: the art in pixels with no words, so the object has to
// speak for itself.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { flattenPath } from "../geometry.mjs";
import { encodePng } from "../png.mjs";
import { MARKS } from "./marks.mjs";
import { rasterise, rowsOf } from "./object.mjs";
import { esc, tilesOf, tilesSvg } from "./tiles.mjs";
import { FIELD, GROUNDS, INK, PAGE, SPAN, TILES_SHEET } from "./theme.mjs";

const FONTS = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..", "fonts");
/** The faces a tiles poster sets type in. */
export const TILES_FONTS = [
  ["Inter Display", 600, "inter-display-600.woff2", "font/woff2", "woff2"],
  ["Commit Mono", 400, "commit-400.otf", "font/otf", "opentype"],
];
const faces = () => {
  const missing = TILES_FONTS.filter(([, , file]) => !fs.existsSync(path.join(FONTS, file)));
  if (missing.length) throw new Error(`fonts missing in ${FONTS} (${missing.map((f) => f[2]).join(", ")}): reinstall @litterthanlit/vyo`);
  return TILES_FONTS.map(([family, weight, file, type, format]) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:${type};base64,${fs.readFileSync(path.join(FONTS, file)).toString("base64")}) format("${format}")}`).join("\n");
};

/** The poster as an SVG file. */
export const tilesFile = (spec, facts) => `<?xml version="1.0" encoding="UTF-8"?>\n${tilesSvg(spec, tilesOf(spec, facts), faces())}\n`;

/** The poster as one HTML page: the same SVG, scaled to the window on screen and to the sheet in print. */
export function tilesPage(spec, facts, prelude) {
  const layout = tilesOf(spec, facts);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(spec.product.name)} poster</title><style>
* { box-sizing: border-box; margin: 0; padding: 0 }
html, body { background: ${layout.ground} }
.sheet { width: ${TILES_SHEET.width}px; height: ${TILES_SHEET.height}px; overflow: hidden; background: ${layout.ground}; color: ${INK}; fill: ${INK} }
.sheet svg { display: block; width: 100%; height: 100% }
</style></head><body><div class="sheet">
${tilesSvg(spec, layout, faces())}
</div><script>${prelude}
window.fontsReady.then(() => { window.drawn = true; });</script></body></html>`;
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const ZOOM = 4;
const CUTS = Object.fromEntries(Object.entries(MARKS).map(([k, d]) => [k, flattenPath(d).paths]));
const within = (ring, x, y) => {
  let hit = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[ax, ay], [bx, by]] = [ring[i], ring[j]];
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) hit = !hit;
  }
  return hit;
};
const marked = (ch, u, v) => CUTS[ch].some((ring) => within(ring, u * 24, v * 24));

/** Draws squares of `at(u, v) → hex or null` onto a small sheet, four samples to a pixel. */
function draw(ground, squares) {
  const [w, h] = [PAGE.width / ZOOM, PAGE.height / ZOOM];
  const G = 2;
  const big = new Uint8Array(w * G * h * G * 3);
  const base = rgb(ground);
  for (let i = 0; i < big.length; i++) big[i] = base[i % 3];
  const k = G / ZOOM;
  for (const { x, y, size, at } of squares) {
    const [x0, y0, x1, y1] = [x, y, x + size, y + size].map((n) => Math.round(n * k));
    for (let py = Math.max(0, y0); py < Math.min(h * G, y1); py++) for (let px = Math.max(0, x0); px < Math.min(w * G, x1); px++) {
      const hex = at((px + 0.5 - x0) / (x1 - x0), (py + 0.5 - y0) / (y1 - y0));
      if (hex) big.set(rgb(hex), (py * w * G + px) * 3);
    }
  }
  const out = new Uint8Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let c = 0; c < 3; c++) {
    let n = 0;
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) n += big[((y * G + j) * w * G + x * G + i) * 3 + c];
    out[(y * w + x) * 3 + c] = Math.round(n / (G * G));
  }
  return encodePng(w, h, out);
}

/** The finished art at a quarter of its size. Letters are small bars, as they look from across a room. */
export function tilesImage(spec, facts) {
  const { tiles, letters, cell, rows, ground, ink } = tilesOf(spec, facts);
  const place = (c, s) => ({ x: PAGE.margin + c.x * cell, y: PAGE.foot - (rows - c.y) * cell, size: s * cell });
  // Type covers about half of its box, so a bar of it reads as half ink.
  const faint = `#${rgb(ground).map((n) => Math.round(n * 0.6 + 6).toString(16).padStart(2, "0")).join("")}`;
  return draw(ground, [
    ...letters.map((l) => {
      const front = l.solid ? (l.tint !== null ? ink[Math.floor(l.tint * ink.length)] : ground) : l.inked ? faint : INK;
      const back = l.inked ? INK : null;
      const bar = (u, v) => l.ch !== " " && u > 0.38 && u < 0.6 && v > 0.34 && v < 0.66;
      return { ...place(l, 1), at: (u, v) => ((l.solid ? marked(l.ch, u, v) : bar(u, v)) ? front : back) };
    }),
    ...tiles.map((t) => ({ ...place(t, t.s), at: (u, v) => (marked(t.mark, u, v) ? INK : t.colour) })),
  ]);
}

/** The object alone, black for text and blue for tiles: what sketch shows when the tiles cannot be placed. */
export function objectImage(spec) {
  const { object } = spec.figure.regions[0];
  const columns = object.columns ?? 54;
  const grid = rasterise({ ...object, dissolve: 0 }, columns, 1);
  const cell = SPAN / columns;
  const square = (hex) => (c) => ({ x: PAGE.margin + c.x * cell, y: PAGE.foot - (rowsOf(columns) - c.y) * cell, size: cell, at: () => hex });
  return draw(GROUNDS[spec.ground] ?? GROUNDS.paper, [...[...grid.text.values()].map(square(INK)), ...[...grid.tiles.values()].map(square("#3b82f6"))]);
}

/** How the object sits on its field: its share of it, its width and height in units, and what falls outside. */
export function objectStats(object) {
  const columns = object.columns ?? 54;
  const { text, tiles, rows } = rasterise({ ...object, dissolve: 0 }, columns, 1);
  const cells = [...text.values(), ...tiles.values()];
  const unit = FIELD.width / columns;
  const spread = (k) => (cells.length ? (Math.max(...cells.map((c) => c[k])) - Math.min(...cells.map((c) => c[k])) + 1) * unit : 0);
  const xs = object.layers ? object.layers.filter((l) => l.as !== "cut" && !l.clip).flatMap((l) => flattenPath(l.path).paths?.flat() ?? []) : [];
  const past = xs.length ? Math.max(-Math.min(...xs.map((p) => p[0])), Math.max(...xs.map((p) => p[0])) - FIELD.width, -Math.min(...xs.map((p) => p[1])), Math.max(...xs.map((p) => p[1])) - FIELD.height) : 0;
  return { text: text.size, tiles: tiles.size, share: cells.length / (columns * rows), width: spread("x"), height: spread("y"), top: cells.length ? Math.min(...cells.map((c) => c.y)) * unit : 0, past };
}
