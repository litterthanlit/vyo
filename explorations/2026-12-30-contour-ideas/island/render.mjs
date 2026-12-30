// node render.mjs    draws Leaflet as an island in the shape of the mouse pointer into out/
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../../.cursor/skills/vyo/tools/lib/browser.mjs";
import * as land from "./terrain.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url)), at = (...p) => path.join(HERE, ...p);
const { units } = JSON.parse(fs.readFileSync(at("../../2026-12-30-tile-posters/data/leaflet.json"), "utf8"));
const [W, H] = [840, 1190];
const SEA = ["#ff7db1", "#ff9cc4", "#ffbdd8"];                                       // deep to shallow
const BEACH = "#ff3b12", INK = "#06202c";
const LAND = ["#fff3d9", "#ffd02e", "#2fb56b", "#08785a", "#063f46", "#04161f"];          // low to high
const SCALE = 1.27, PLACE = [44, 40], SPECK = 6, BEACH_WIDTH = 11;
// Where each folder's range sits on the pointer.
const ANCHORS = {
  "src/map": [222, 470], "src/map/handler": [90, 580], "src/layer/tile": [100, 262], "src/layer": [330, 440], "src/layer/marker": [460, 520],
  "src/layer/vector": [315, 690], "src/core": [55, 420], "src/dom": [215, 310], "src/geo": [40, 150], "src/geo/crs": [28, 110],
  "src/geo/projection": [40, 190], "src/geometry": [350, 790], "src/control": [50, 670], src: [20, 70],
};

// The ground, sampled on a grid. The bends only push points sideways, so they move no height and add no hill.
const n = (seed, size) => land.noise(seed, size), [bx, by, fx, fy, coast, deep] = [n(3, 90), n(4, 90), n(8, 34), n(9, 34), n(11, 42), n(12, 170)];
const shift = (x, y) => [bx(x, y) * 22 + fx(x, y) * 7, by(x, y) * 22 + fy(x, y) * 7];
const bend = (x, y) => { const [a, b] = shift(x, y); return [x + a, y + b]; };
const unbend = (X, Y) => { let [x, y] = [X, Y]; for (let i = 0; i < 12; i++) { const [a, b] = shift(x, y); x = X - a; y = Y - b; } return [x, y]; };
const hills = land.layOut(units, ANCHORS, unbend, 44);
const sample = (x0, y0, x1, y1, step, f) => {
  const nx = Math.ceil((x1 - x0) / step), ny = Math.ceil((y1 - y0) / step), v = new Float64Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[j * nx + i] = f(x0 + i * step, y0 + j * step);
  return { x0, y0, nx, ny, step, v };
};
const ground = sample(-20, -20, 600, 920, 1, (x, y) => land.heightAt(hills, ...bend(x, y)));
const shore = sample(-300, -300, 900, 1200, 3, (x, y) => { const d = land.edgeDistance(land.CURSOR, x, y); return d + coast(x, y) * 4 + deep(x, y) * Math.min(38, Math.abs(d) * 0.4); });

// Proof: count the hills in the finished ground, pair each with its own file, and check height against length.
const dry = { ...ground, v: ground.v.map((h, k) => (land.edgeDistance(land.CURSOR, ground.x0 + (k % ground.nx) * ground.step, ground.y0 + Math.floor(k / ground.nx) * ground.step) > BEACH_WIDTH + 5 ? h : 0)) };
const found = land.summits(dry, land.INTERVAL); // each stands clear of its pass by a full line, so has a ring of its own
const paired = hills.filter((p) => found.filter((s) => Math.hypot(s.x - p.x, s.y - p.y) < 5 && Math.abs(s.h - land.heightOf(p.lines)) < 0.6).length === 1);
const rising = [...hills].sort((a, b) => a.lines - b.lines).every((p, i, all) => !i || p.h > all[i - 1].h || p.lines === all[i - 1].lines);
// and each hill must be seen: at least one printed line that goes round it and round no other.
const within = (r, x, y) => land.edgeDistance(r, x, y) > 0, ringed = new Set();
for (let h = land.INTERVAL; h < 42; h += land.INTERVAL) for (const r of land.rings(ground, h)) if (Math.abs(land.area(r)) > SPECK) { const own = hills.filter((p) => within(r, p.x, p.y)); if (own.length === 1 && r.every(([x, y]) => land.edgeDistance(land.CURSOR, x, y) > BEACH_WIDTH)) ringed.add(own[0]); }
console.log(`${units.length} files, ${found.length} hills, ${paired.length} matched to their file, ${ringed.size} with a line of their own, longer is higher: ${rising}`);
if ([found.length, paired.length, ringed.size].some((n) => n !== units.length) || !rising) throw new Error("The island does not match the files.");

const outline = (ring) => `M${ring.map((p) => p.map((c) => c.toFixed(1)).join(" ")).join("L")}Z`;
const draw = (grid, level, facet, least = 25) => land.rings(grid, level).filter((r) => Math.abs(land.area(r)) > least)
  .map((r) => outline(land.cut(r, facet))).join("");
const fill = (color, d) => `<path fill="${color}" d="${d}"/>`;
let lines = ""; // between two colours, each line is printed in the colour of the band above it, so it costs no extra ink
for (let h = land.INTERVAL; h < 42; h += land.INTERVAL) { const band = land.BANDS.filter((b) => b <= h + 1e-6).length; if (band && Math.abs(land.BANDS[band - 1] - h) < 1e-6) continue; lines += `<path stroke="${LAND[band < 4 ? band + 1 : 3]}" d="${draw(ground, h, 1, SPECK)}"/>`; }
const island = `<g transform="translate(${PLACE}) scale(${SCALE})">
${fill(SEA[1], draw(shore, -122, 5))}${fill(SEA[2], draw(shore, -46, 5))}${fill(BEACH, outline(land.CURSOR))}
<clipPath id="dry"><path d="${outline(land.inset(land.CURSOR, BEACH_WIDTH))}"/></clipPath><g clip-path="url(#dry)">${fill(LAND[0], "M-50-50H700V950H-50Z")}
${land.BANDS.map((h, i) => fill(LAND[i + 1], draw(ground, h, 1, SPECK))).join("\n")}
<g fill="none" stroke-width=".75" stroke-linejoin="round">${lines}</g></g></g>`;

const font = (name) => fs.readFileSync(at("../../../.cursor/skills/vyo/fonts", name)).toString("base64");
const right = (rows, y, size, lead, extra = "") => rows.map((t, i) => `<text x="${W - 44}" y="${y + i * lead}" font-size="${size}" ${extra}>${t}</text>`).join("");
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>@font-face{font-family:D;src:url(data:font/woff2;base64,${font("inter-display-600.woff2")})}@font-face{font-family:T;src:url(data:font/woff2;base64,${font("inter-500.woff2")})}text{font-family:D;fill:${INK};text-anchor:end;letter-spacing:-.04em}.t{font-family:T;letter-spacing:-.01em}</style>
<rect width="${W}" height="${H}" fill="${SEA[0]}"/>${island}
${right(["Puts a map", "on any", "website."], 116, 98, 92)}
${right(["Leaflet"], 1090, 66, 0)}
${right(["83 files, 83 hills.", "Longer file, higher hill."], 1124, 17, 22, 'class="t"')}
</svg>`;

fs.mkdirSync(at("out"), { recursive: true });
fs.writeFileSync(at("out/island.svg"), svg);
const browser = await launchChromium();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: at("out/island.png") });
} finally { await browser.close(); }
