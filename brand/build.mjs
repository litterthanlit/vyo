// node brand/build.mjs   writes every logo file in this folder, and carries the shapes into the site:
//   site/assets/favicon.svg, and the #logo-lockup and #logo-mark symbols in site/index.html
// It needs npm install in .cursor/skills/vyo and, if Playwright has no browser, VYO_CHROMIUM.
// After a change, also run explorations/2026-12-30-reads-draws/build.mjs, then site/tools/build-art.mjs.
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../.cursor/skills/vyo/tools/lib/browser.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const SITE = fileURLToPath(new URL("../site/", import.meta.url));
const INK = "#0b0b0c", PAPER = "#f3f1ea", ORANGE = "#ff6a2b", BLUE = "#3b82f6", GREEN = "#35b47c";

const n = (v) => +v.toFixed(3);
const poly = (...pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;
const square = (x, y, s) => poly([x, y], [x + s, y], [x + s, y + s], [x, y + s]);
const fill = (c, d) => `<path fill="${c}" d="${d}"/>`;

// The mark, 26 x 22. The stroke is 8 wide and leans 6 in 22. The tiles are 5, 7 and 10: each about twice the area
// of the last. The first one bites the foot of the stroke, with its corner exactly on the stroke's edge; the ink runs
// 0.15 under it, so no line of background shows between them.
const edge = (y) => 8 + (6 * y) / 22;
const mark = (ink) =>
  fill(ink, poly([0, 0], [8, 0], [edge(17.55), 17.55], [edge(17.55), 22], [6, 22]))
  + fill(ORANGE, square(edge(17), 17, 5)) + fill(BLUE, square(14, 10, 7)) + fill(GREEN, square(16, 0, 10));

// The small drawings sit on a 16-unit grid, so every tile lands on whole pixels at 16 and 32.
const smallStroke = (top) => poly([0, top], [5, top], [8, top + 11], [8, top + 14], [3.818, top + 14]);
const small = (ink) => `<path ${ink} d="${smallStroke(1)}"/>` + fill(ORANGE, square(8, 12, 3)) + fill(BLUE, square(9, 8, 4)) + fill(GREEN, square(9, 1, 7));
// One colour has nothing to tell the tiles apart, so they stand one unit clear of the stroke and of each other.
const mono = (ink) => fill(ink, smallStroke(0) + square(9, 12, 2) + square(9, 7, 4) + square(10, 0, 6));

// The y and o are drawn, not set in a font. x-height 20, and the o overshoots by 0.4.
const Y = poly([0, 0], [7, 0], [11.6, 12.4], [15.8, 0], [22.6, 0], [12.8, 27.5], [6, 27.5], [8.05, 21.76]);
const O = "M10.8 -.4C17.6 -.4 21.6 3.6 21.6 10S17.6 20.4 10.8 20.4 0 16.4 0 10 4 -.4 10.8 -.4zM10.8 5.4C8.2 5.4 6.7 7 6.7 10S8.2 14.6 10.8 14.6 14.9 13 14.9 10 13.4 5.4 10.8 5.4z";
const lockup = (ink) => `${mark(ink)}<g transform="translate(28 0) scale(1.1)" fill="${ink}"><path d="${Y}"/><path transform="translate(22.6 0)" fill-rule="evenodd" d="${O}"/></g>`;

const MARK = "0 0 26 22", LOCKUP = "0 -0.44 76.62 30.69";
const svg = (box, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}">${body}</svg>\n`;
// 572 of 1024 wide, so each unit is 22 pixels. It sits 20 below centre because the V is heavier at the top.
const avatar = (bg, ink) => svg("0 0 1024 1024", `<path fill="${bg}" d="${square(0, 0, 1024)}"/><g transform="translate(226 290) scale(22)">${mark(ink)}</g>`);
const FILES = {
  "logo-lockup": svg(LOCKUP, lockup(INK)),
  "logo-lockup-reversed": svg(LOCKUP, lockup(PAPER)),
  mark: svg(MARK, mark(INK)),
  "mark-reversed": svg(MARK, mark(PAPER)),
  "mark-mono": svg("0 0 16 14", mono(INK)),
  "mark-mono-reversed": svg("0 0 16 14", mono(PAPER)),
  favicon: svg("0 0 16 16", `<style>.i{fill:${INK}}@media(prefers-color-scheme:dark){.i{fill:${PAPER}}}</style>${small('class="i"')}`),
};
const PNGS = {
  ...Object.fromEntries(["logo-lockup", "logo-lockup-reversed", "mark", "mark-reversed"].map((name) => [name, FILES[name]])),
  "avatar-1024": avatar(PAPER, INK),
  "avatar-dark-1024": avatar(INK, PAPER),
};

for (const [name, art] of Object.entries(FILES)) fs.writeFileSync(`${HERE}${name}.svg`, art);
const browser = await launchChromium();
try {
  const page = await browser.newPage();
  for (const [name, art] of Object.entries(PNGS)) {
    const [, , w, h] = art.match(/viewBox="([^"]+)"/)[1].split(" ").map(Number);
    await page.setViewportSize({ width: 1024, height: Math.ceil((1024 * h) / w) });
    await page.setContent(`<style>body{margin:0}svg{display:block;width:1024px}</style>${art}`);
    await page.screenshot({ path: `${HERE}${name}.png`, omitBackground: true });
  }
} finally {
  await browser.close();
}

fs.writeFileSync(`${SITE}assets/favicon.svg`, FILES.favicon);
let index = fs.readFileSync(`${SITE}index.html`, "utf8");
for (const [id, box, body] of [["logo-lockup", LOCKUP, lockup("currentColor")], ["logo-mark", MARK, mark("currentColor")]]) {
  const symbol = new RegExp(`<symbol id="${id}"[\\s\\S]*?</symbol>`);
  if (!symbol.test(index)) throw new Error(`no #${id} symbol in site/index.html`);
  index = index.replace(symbol, `<symbol id="${id}" viewBox="${box}">${body}</symbol>`);
}
fs.writeFileSync(`${SITE}index.html`, index);
