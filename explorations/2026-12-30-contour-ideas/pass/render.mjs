// node render.mjs   draws the poster into out/pass.svg and out/pass.png
// Two summits, one line. Heights are real line counts from Hypher; every line is one step of STEP lines of code.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../../.cursor/skills/vyo/tools/lib/browser.mjs";
import { both, closed, eight, landscape, loop, nearest, ring } from "./land.mjs";

const at = (...p) => path.join(path.dirname(fileURLToPath(import.meta.url)), ...p);
const [W, H] = [840, 1190];
const NIGHT = "#0b0d14", HOT = "#ff4d1f", PINK = "#f7a8cf", BLUE = "#2f6bff", WHITE = "#ffffff";
const LINE = 13, HERO = 49, STEP = 3000;

const { facts } = JSON.parse(fs.readFileSync(at("../../2026-11-07-abstract-fields/hypher-facts.json"), "utf8"));
const loc = (id) => facts.find((f) => f.id === `area:hypher-web/${id}`).loc;
const [app, server, shared] = ["src", "convex", "shared"].map(loc);

const land = landscape({
  a: { x: 502, y: 356, long: 1.06, turn: -1.2 },
  b: { x: 207, y: 899, long: 1.06, turn: -1.0 },
  rise: [app / STEP, server / STEP],
  soft: 1.9,
  warp: [[34, 820, 0.5, 0.4], [11, 430, 2.1, 1.9]],
});
const lines = (count, top, sign) => Array.from({ length: Math.floor(count / STEP) }, (_, i) => ring(land, sign * (i + 1), land.tops[top], [1, 0]));
const appLines = lines(app, 0, 1), serverLines = lines(server, 1, 1), sharedLines = lines(shared, 0, -1);
const { loopA, loopB, angle } = eight(land);

const stroke = (d, color, width) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`;
const rings = (set, color) => set.map((p) => stroke(closed(p), color, LINE)).join("\n");
const words = (x, y, size, rows, weight = 600, track = -0.035, lead = 0.98) => rows.map((t, i) => `<text x="${x}" y="${y + i * size * lead}" font-family="${weight === 600 ? "Display" : "Text"}" font-size="${size}" letter-spacing="${size * track}" fill="${WHITE}">${t}</text>`).join("");
const font = (name, file) => `@font-face{font-family:${name};src:url(data:font/woff2;base64,${fs.readFileSync(at("../../../.cursor/skills/vyo/fonts", file)).toString("base64")})}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>${font("Display", "inter-display-600.woff2")}${font("Text", "inter-500.woff2")}</style>
<rect width="${W}" height="${H}" fill="${NIGHT}"/>
${rings(sharedLines, HOT)}
<path d="${loop(loopA)}" fill="${PINK}"/><path d="${loop(loopB)}" fill="${BLUE}"/>
${rings(appLines, NIGHT)}
${rings(serverLines, NIGHT)}
${stroke(both(loopA, loopB), HOT, HERO)}
${words(36, 76, 50, ["Hypher"])}
${words(501, 1008, 50, ["Switch agents", "without", "starting over."])}
${words(502, 1139, 14, ["Pink is the app, blue is the server.", `One line for every ${STEP.toLocaleString("en-US")} lines of code.`], 500, 0, 1.3)}
</svg>`;

const slit = (set) => nearest(set[0], [...loopA, ...loopB]) - HERO / 2 - LINE / 2;
console.log(`app ${app}, server ${server}, shared ${shared}; crossing ${angle.toFixed(1)} degrees at height ${land.height(...land.pass).toExponential(1)}`);
console.log(`narrowest gap beside the eight: app ${slit(appLines).toFixed(1)}, server ${slit(serverLines).toFixed(1)}, shared ${slit(sharedLines).toFixed(1)} px`);
console.log(`${appLines.length} lines on the app, ${serverLines.length} on the server, ${sharedLines.length} round both, and the eight`);

fs.mkdirSync(at("out"), { recursive: true });
fs.writeFileSync(at("out/pass.svg"), svg);
const browser = await launchChromium();
try {
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
  await page.setContent(`<!doctype html><style>body{margin:0}svg{display:block}</style>${svg}`);
  await page.evaluate(() => document.fonts.ready);
  const boxes = await page.evaluate(() => [...document.querySelectorAll("text")].map((t) => { const b = t.getBBox(), s = parseFloat(t.getAttribute("font-size")), y = +t.getAttribute("y"); return [b.x, y - s * 0.74, b.x + b.width, y + s * 0.2]; }));
  const clear = Math.min(...boxes.flatMap(([l, t, r, b]) => sharedLines.flat().map(([x, y]) => Math.hypot(Math.max(l - x, 0, x - r), Math.max(t - y, 0, y - b))))) - LINE / 2;
  const right = W - Math.max(...boxes.map((b) => b[2]));
  console.log(`type clears the lines by ${clear.toFixed(1)} px, right margin ${right.toFixed(1)}`);
  if (clear < 12 || right < 34) throw new Error("the type is too close to a line or the edge");
  await page.screenshot({ path: at("out/pass.png") });
} finally {
  await browser.close();
}
