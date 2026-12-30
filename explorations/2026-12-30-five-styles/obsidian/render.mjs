// node render.mjs [hypher] [redis]    prints out/obsidian-<subject>.png
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../../.."), SKILL = path.join(ROOT, ".cursor/skills/vyo"), OLD = path.join(HERE, "../../2026-12-30-original-styles-stronger");
const { chromium } = createRequire(path.join(SKILL, "x.js"))("playwright");
const args = process.argv.slice(2);
const SUBJECTS = {
  hypher: { name: "Hypher", facts: "explorations/2026-11-07-abstract-fields/hypher-facts.json", accent: /^hypher-web\/shared\//, keep: [520, 870], type: { x: 50, size: 66, base: 1138, lines: ["Switch agents", "without", "starting over."] } },
  redis: { name: "Redis", facts: "docs/collage/redis-facts.json", accent: /expire|lazyfree|evict|ebuckets/, keep: [520, 950], type: { x: 50, size: 62, base: 1138, lines: ["Give a key sixty", "seconds to live."] } },
};
const BIG = 40, UNIT = 2.6, LEAST = 5; // height in pixels of the biggest file's name, the fine step of the packing, and the smallest name
function config(subject) {
  const s = SUBJECTS[subject], files = Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, s.facts))).files).filter(([, f]) => !f.gen), plain = files.filter(([p]) => !/[[(]/.test(p.split("/").slice(-2).join("/"))); // folders like [[...slug]] do not read as names
  const last = (p) => p.split("/").at(-1), seen = {}; for (const [p] of files) seen[last(p)] = (seen[last(p)] || 0) + 1;
  // a name that many folders share (route.ts, index.ts) carries its folder with it
  const sized = (list) => { const top = Math.max(...list.map(([, f]) => f.loc)); return list.map(([p, f]) => ({ s: seen[last(p)] > 1 ? p.split("/").slice(-2).join("/") : last(p), loc: f.loc, size: Math.max(LEAST, BIG * Math.sqrt(f.loc / top)) })).sort((a, b) => b.loc - a.loc || (a.s < b.s ? -1 : 1)); };
  return { subject, unit: UNIT, least: LEAST, keep: s.keep, type: s.type, small: `${s.name}  ${files.reduce((n, [, f]) => n + f.loc, 0).toLocaleString("en-US")} lines of code`,
    accent: sized(plain.filter(([p]) => s.accent.test(p))), names: sized(plain.filter(([p]) => !s.accent.test(p))) };
}
const face = (n, w, f, t) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/${t};base64,${fs.readFileSync(path.join(SKILL, "fonts", f)).toString("base64")})}`;
const js = [path.join(OLD, "drawings.js"), path.join(OLD, "styles.js"), path.join(HERE, "obsidian.js")].map((f) => fs.readFileSync(f)).join("\n");
const html = `<style>${face("Inter Display", 600, "inter-display-600.woff2", "woff2")}${face("Inter Display", 900, "inter-display-900.woff2", "woff2")}${face("Commit Mono", 400, "commit-400.otf", "otf")}</style><canvas></canvas><script>${js}</script>`;
fs.mkdirSync(path.join(HERE, "out"), { recursive: true });
const b = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || "/opt/pw-browsers/chromium" }), page = await b.newPage();
page.on("pageerror", (e) => console.error(e)); await page.setContent(html);
for (const subject of Object.keys(SUBJECTS).filter((s) => args.includes(s) || !args.some((a) => a in SUBJECTS))) {
  const t = Date.now(), info = await page.evaluate((c) => window.drawObsidian(c), config(subject));
  fs.writeFileSync(path.join(HERE, "out", `obsidian-${subject}.png`), Buffer.from((await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
  console.log(subject, Date.now() - t + "ms", JSON.stringify(info));
}
await b.close();
