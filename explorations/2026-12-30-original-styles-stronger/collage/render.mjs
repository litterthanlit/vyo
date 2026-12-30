// node render.mjs hypher|redis [clean|mid|raw|0..1] [out.png]   Prints one poster at 1680 x 2380.
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as subjects from "./subjects.mjs";

const here = dirname(fileURLToPath(import.meta.url)), root = join(here, "../../.."), skill = join(root, ".cursor/skills/vyo");
const { chromium } = createRequire(join(skill, "package.json"))("playwright");
const FACTS = { hypher: "explorations/2026-11-07-abstract-fields/hypher-facts.json", redis: "docs/collage/redis-facts.json" };

const SETTINGS = { clean: 0, mid: 0.32, raw: 1 };
const [which, dial = "clean", out = join(here, "../out", `collage-${which}${dial === "clean" ? "" : `-${dial}`}.png`)] = process.argv.slice(2);
const grit = SETTINGS[dial] ?? Number(dial);
if (!(grit >= 0 && grit <= 1)) throw new Error(`grit is clean, mid, raw or a number from 0 to 1, not ${dial}`);
const facts = JSON.parse(readFileSync(join(root, FACTS[which]), "utf8"));
const cfg = which === "redis" ? subjects.redis(grit) : subjects.hypher();
cfg.grit = grit;
cfg.seed = parseInt(facts.hash.slice(0, 7), 16);

// Hand the files to the faces. The accent face takes the files of the accent area; the rest go out folder by
// folder, each face taking as many as its share of the sheet. The bigger the file, the bigger its piece.
const files = Object.entries(facts.files).map(([path, f]) => ({ path, area: f.area, loc: f.loc || 1, w: (f.loc + 12) ** (cfg.power || 0.85) }))
  .filter(f => !cfg.source || cfg.source.some(a => f.area.startsWith(a))).sort((a, b) => (a.path < b.path ? -1 : 1));
const polyArea = p => Math.abs(p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;
const accent = cfg.faces.filter(f => f.accent), plain = cfg.faces.filter(f => !f.accent);
const isAccent = f => f.area === cfg.accentArea || cfg.accentPaths?.some(p => f.path.includes(p));
const deal = (list, faces) => {
  const total = list.reduce((n, f) => n + f.w, 0), sheet = faces.reduce((n, f) => n + polyArea(f.clip || f.quad), 0);
  let i = 0, sum = 0, goal = 0;
  faces.forEach((face, k) => {
    goal += polyArea(face.clip || face.quad) / sheet * total; face.files = [];
    while (i < list.length && (k === faces.length - 1 || !face.files.length || (sum + list[i].w / 2 < goal && list.length - i > faces.length - k - 1))) { face.files.push(list[i]); sum += list[i++].w; }
    face.files.sort((a, b) => b.w - a.w);
  });
};
// With grit, a share of the files has come loose and flies off the trailing end; the rest stay on the faces.
// How busy a file is (imports in and out, or its length when the scan has no imports, as in C) sets how many scraps gather on it.
cfg.loose = [];
if (grit) {
  const links = {};
  for (const i of facts.imports) for (const p of i) links[p] = (links[p] || 0) + 1;
  files.forEach(f => { f.heat = facts.imports.length ? Math.min(1, Math.log2(1 + (links[f.path] || 0)) / 4) : Math.min(1, Math.max(0, Math.log2(f.loc / 40) / 6)); });
  const every = 1.4 / grit;
  let n = 0;
  files.filter(f => !isAccent(f)).forEach((f, i) => { if (i >= n) { cfg.loose.push(f); n += every; } });
}
const flown = new Set(cfg.loose);
deal(files.filter(isAccent), accent);
deal(files.filter(f => !isAccent(f) && !flown.has(f)), plain);
console.log(cfg.faces.map(f => `${f.id}: ${f.files.length} files`).join(", "));

const font = (family, weight, file) => `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:font/${file.split(".")[1]};base64,${readFileSync(join(skill, "fonts", file)).toString("base64")})}`;
const browser = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || "/opt/pw-browsers/chromium" });
const page = await browser.newPage({ viewport: { width: 840, height: 1190 }, deviceScaleFactor: 2 });
page.on("pageerror", e => { console.error(e); process.exitCode = 1; });
await page.setContent(`<style>${font("Newsreader", 400, "newsreader-400.ttf")}${font("Inter Display", 600, "inter-display-600.woff2")}body{margin:0}canvas{display:block;width:840px;height:1190px}</style><canvas width=1680 height=2380></canvas>`);
await page.addScriptTag({ content: readFileSync(join(here, "collage.js"), "utf8") });
await page.addScriptTag({ content: readFileSync(join(here, "grit.js"), "utf8") });
console.log(await page.evaluate(async cfg => {
  await Promise.all([document.fonts.load("400 100px Newsreader"), document.fonts.load('600 20px "Inter Display"')]);
  const ctx = document.querySelector("canvas").getContext("2d"), c = window.__collage;
  ctx.scale(2, 2); ctx.fillStyle = c.GROUND; ctx.fillRect(0, 0, 840, 1190);
  const pieces = c.cut(cfg); c.paint(ctx, cfg, pieces);
  let note = `${pieces.length} pieces`;
  if (cfg.grit) { const b = window.__grit.build(cfg, pieces, ctx); window.__grit.paint(ctx, cfg, b); note += `, ${b.frags.length} scraps, ${b.bites.length} holes, ${b.shed.length} loose files`; }
  c.type(ctx, cfg);
  return note;
}, cfg));
await page.screenshot({ path: out });
await browser.close();
