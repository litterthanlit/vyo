// node render.mjs [hypher] [redis]   prints out/riso-<subject>.png, 1680x2380
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../../.."), SKILL = path.join(ROOT, ".cursor/skills/vyo"), PREV = path.join(HERE, "../../2026-12-30-original-styles-stronger");
const { chromium } = createRequire(path.join(SKILL, "x.js"))("playwright");

// headline and small line as in the earlier render.mjs
const SUBJECTS = {
  hypher: { name: "Hypher", facts: "explorations/2026-11-07-abstract-fields/hypher-facts.json", type: { x: 50, size: 66, base: 1138, lines: ["Switch agents", "without", "starting over."] } },
  redis: { name: "Redis", facts: "docs/collage/redis-facts.json", type: { x: 50, size: 62, base: 1138, lines: ["Give a key sixty", "seconds to live."] } },
};
function config(subject) {
  const { name, facts, type } = SUBJECTS[subject];
  const files = Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, facts))).files).filter(([, f]) => !f.gen).map(([n, f]) => [n, f.loc]).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  return { subject, type, files, small: `${name}  ${files.reduce((s, f) => s + f[1], 0).toLocaleString("en-US")} lines of code` };
}
const face = (n, w, f, t) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/${t};base64,${fs.readFileSync(path.join(SKILL, "fonts", f)).toString("base64")})}`;
const js = (d, f) => fs.readFileSync(path.join(d, f), "utf8");
const html = `<style>${face("Inter Display", 600, "inter-display-600.woff2", "woff2")}${face("Commit Mono", 400, "commit-400.otf", "otf")}</style><canvas></canvas><script>${js(PREV, "drawings.js")}\n${js(PREV, "styles.js")}\n${js(HERE, "riso.js")}</script>`;

const asked = process.argv.slice(2).filter((a) => SUBJECTS[a]);
const b = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || "/opt/pw-browsers/chromium" });
const page = await b.newPage(); page.on("pageerror", (e) => console.error(e)); await page.setContent(html);
fs.mkdirSync(path.join(HERE, "out"), { recursive: true });
for (const s of asked.length ? asked : Object.keys(SUBJECTS)) {
  const url = await page.evaluate((c) => window.printRiso(c), config(s));
  fs.writeFileSync(path.join(HERE, "out", `riso-${s}.png`), Buffer.from(url.split(",")[1], "base64"));
  console.log(s);
}
await b.close();
