// node render.mjs [style ...] [subject ...] [clean mid raw] [--grit=0.4] [--sheets]
// clean prints out/<style>-<subject>.png, mid and raw print out/<style>-<subject>-<level>.png, --grit prints any setting of the dial
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../.."), SKILL = path.join(ROOT, ".cursor/skills/vyo");
const { chromium } = createRequire(path.join(SKILL, "x.js"))("playwright");
const args = process.argv.slice(2), STYLES = ["contour", "obsidian", "alabaster", "optics", "riso"], pick = (l) => { const p = l.filter((x) => args.includes(x)); return p.length ? p : l; };

// the two settings of the grit dial, picked by eye for each style
const GRIT = { contour: [0.45, 1], obsidian: [0.45, 1], alabaster: [0.45, 1], optics: [0.45, 1], riso: [0.45, 1] };
const facts = { hypher: path.join(ROOT, "explorations/2026-11-07-abstract-fields/hypher-facts.json"), redis: path.join(ROOT, "docs/collage/redis-facts.json") };
const SUBJECTS = {
  hypher: { name: "Hypher", type: { x: 50, size: 66, base: 1138, lines: ["Switch agents", "without", "starting over."] }, slices: { from: 540, height: 200 }, tip: [790, 50], drift: [-34, 26], wake: { from: 520, mid: 690, raw: 560, ramp: 250, count: 34, folds: 17, face: "keel" } },
  redis: { name: "Redis", type: { x: 50, size: 62, base: 1138, lines: ["Give a key sixty", "seconds to live."] }, slices: { from: 690, height: 200 }, tip: [-900, 0], drift: [26, 34], wake: { from: 520, mid: 690, raw: 590, ramp: 250, count: 34, folds: 17, face: "blade" } },
};
function data(subject) {
  const all = Object.entries(JSON.parse(fs.readFileSync(facts[subject])).files).filter(([, f]) => !f.gen), files = all.map(([, f]) => f), by = new Map();
  for (const f of files) by.set(f.area, (by.get(f.area) || 0) + f.loc);
  return { files: all.map(([n, f]) => [n, f.loc]).sort((a, b) => (a[0] < b[0] ? -1 : 1)), lines: files.reduce((s, f) => s + f.loc, 0), areas: [...by].sort((a, b) => (a[0] < b[0] ? -1 : 1)) };
}
export function config(subject, style, grit = 0) {
  const s = SUBJECTS[subject], d = data(subject), top = [...d.areas].sort((a, b) => b[1] - a[1]).slice(0, 3), sum = top.reduce((n, a) => n + Math.sqrt(a[1]), 0);
  let y = s.slices.from; // the three largest folders set the heights of the three slices
  const slices = top.map((a, i) => { const y0 = y; y += (s.slices.height * Math.sqrt(a[1])) / sum; return { y0: Math.round(y0), y1: Math.round(y), dx: [-58, -32, -13][i] }; });
  return { subject, style, grit, files: d.files, tip: s.tip, drift: s.drift, wake: s.wake, type: s.type, small: `${s.name}  ${d.lines.toLocaleString("en-US")} lines of code`, areas: d.areas, slices, disp: 14,
    lines: { wing: 10, inner: 7, fold: 6, keel: 11, bow: 12, blade: 7, edge: 4, collar: 7 } };
}
const face = (n, w, f, t) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/${t};base64,${fs.readFileSync(path.join(SKILL, "fonts", f)).toString("base64")})}`;
const html = `<style>${face("Inter Display", 600, "inter-display-600.woff2", "woff2")}${face("Commit Mono", 400, "commit-400.otf", "otf")}body{margin:0}</style><canvas></canvas><script>${fs.readFileSync(path.join(HERE, "drawings.js"))}\n${fs.readFileSync(path.join(HERE, "styles.js"))}\n${fs.readFileSync(path.join(HERE, "grit.js"))}</script>`;
const OUT = path.join(HERE, "out");
const b = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || "/opt/pw-browsers/chromium" });
const page = await b.newPage(); page.on("pageerror", (e) => console.error(e)); await page.setContent(html);
const shot = async (w, h, body, file) => { const p = await b.newPage({ viewport: { width: w, height: h } }); const tmp = path.join(OUT, ".sheet.html"); fs.writeFileSync(tmp, `<style>body{margin:0;display:flex;flex-wrap:wrap}</style>${body}`); await p.goto("file://" + tmp); await p.screenshot({ path: path.join(OUT, file) }); await p.close(); fs.unlinkSync(tmp); };
const own = args.find((a) => a.startsWith("--grit=")), LEVELS = own ? ["dial"] : pick(["clean", "mid", "raw"]);
for (const style of pick(STYLES)) for (const subject of pick(["hypher", "redis"])) for (const level of LEVELS) {
  const grit = own ? Number(own.slice(7)) : level === "clean" ? 0 : GRIT[style][level === "mid" ? 0 : 1];
  const t = Date.now(), right = await page.evaluate((c) => window.draw(c), config(subject, style, grit));
  fs.writeFileSync(path.join(OUT, `${style}-${subject}${level === "clean" ? "" : "-" + level}.png`), Buffer.from((await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
  console.log(style, subject, level, Date.now() - t + "ms", right.map(Math.round));
}
if (args.includes("--sheets")) {
  const old = (s) => `file://${ROOT}/explorations/2026-11-23-editorial-grammars/h-v3-hypher-styles/hypher-${s}.png`, neu = (s) => `file://${OUT}/${s}-hypher.png`;
  for (const s of STYLES) await shot(1700, 1190, `<body style="background:#1a1a1a;gap:20px"><img width=840 src="${old(s)}"><img width=840 src="${neu(s)}">`, `${s}-before-after.png`);
  const row = (w) => STYLES.map((s) => `<img width=${w} height=${Math.round((w * 1190) / 840)} src="${neu(s)}">`).join("");
  const line = (w, gap) => `<div style="display:flex;gap:${gap}px;padding:26px">${row(w)}</div>`;
  await shot(3356, 1238, `<body style="background:#8a8a8a">${line(640, 26)}${line(160, 26)}`, "series-core.png");
  for (const q of ["hypher", "redis"]) await shot(5 * 440 + 20, 3 * 612 + 20, `<body style="background:#8a8a8a;gap:20px;padding:20px 0 0 20px">${["", "-mid", "-raw"].map((l) => STYLES.map((s) => `<img width=420 height=595 src="file://${OUT}/${s}-${q}${l}.png">`).join("")).join("")}`, `series-grit-${q}.png`);
}
await b.close();
