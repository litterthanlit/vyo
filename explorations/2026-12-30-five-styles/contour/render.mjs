// node render.mjs [hypher] [redis] [--words]   prints out/contour-<subject>[-words].png
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.join(HERE, "../../.."), SKILL = path.join(ROOT, ".cursor/skills/vyo"), OLD = path.join(HERE, "../../2026-12-30-original-styles-stronger");
const { chromium } = createRequire(path.join(SKILL, "x.js"))("playwright");
const args = process.argv.slice(2), words = args.includes("--words"), subjects = args.filter((a) => !a.startsWith("--"));

// lands: which files each face is made of. The first matching rule takes the file.
// names: [text, face, the files it is named after, or a place on the face as [x, y]]
const SUBJECTS = {
  hypher: {
    name: "Hypher", facts: "explorations/2026-11-07-abstract-fields/hypher-facts.json", type: { x: 50, size: 66, base: 1138, lines: ["Switch agents", "without", "starting over."] },
    lands: [["fold", /^hypher-web\/shared/], ["inner", /^packages/], ["wing", /^hypher-web\/src/], ["keel", /./]],
    names: [
      ["components", "wing", /src\/components\/[^/]+$/], ["marketing", "wing", /components\/marketing/], ["src/lib", "wing", /src\/lib/], ["first agent", "wing", [230, 330]], ["shared memory", "wing", [590, 235]],
      ["commands", "inner", /cli\/src\/commands/], ["hypher-cli", "inner", /cli\/src\/[^/]+$/],
      ["handoff note", "fold", [560, 540]], ["shared", "fold", [650, 350]],
      ["convex", "keel", /web\/convex/], ["baton", "keel", /^script/], ["next agent", "keel", [690, 640]], ["chrome", "keel", /extensions\/chrome/], ["still flying", "keel", [740, 960]],
    ],
  },
  redis: {
    name: "Redis", facts: "docs/collage/redis-facts.json", type: { x: 50, size: 62, base: 1138, lines: ["Give a key sixty", "seconds to live."] },
    lands: [["collar", /^src\/(expire|evict|lazyfree|db|ebuckets)\./], ["bow", /^src\//], ["blade", /^deps/], ["edge", /./]],
    names: [
      ["redis-cli", "bow", /src\/redis-cli/], ["cluster", "bow", /src\/cluster/], ["networking", "bow", /src\/networking/], ["replication", "bow", /src\/replication/], ["sentinel", "bow", /src\/sentinel/], ["server", "bow", /src\/server\.c/], ["streams", "bow", /src\/t_stream/],
      ["expire", "collar", /expire/], ["evict", "collar", /evict/],
      ["jemalloc", "blade", /deps\/jemalloc/], ["lua", "blade", /deps\/lua/], ["hiredis", "blade", /deps\/hiredis/],
      ["vector-sets", "edge", /vector-sets/], ["utils", "edge", /^utils/],
    ],
  },
};
function config(subject) {
  const s = SUBJECTS[subject], all = Object.entries(JSON.parse(fs.readFileSync(path.join(ROOT, s.facts))).files).filter(([, f]) => !f.gen).sort((a, b) => (a[0] < b[0] ? -1 : 1)), files = {};
  for (const [n, f] of all) (files[s.lands.find(([, re]) => re.test(n))[0]] ||= []).push([n, f.loc]);
  const names = s.names.map(([text, face, at]) => ({ text, face, at: Array.isArray(at) ? at : null, files: Array.isArray(at) ? null : files[face].flatMap(([n], i) => (at.test(n) ? [i] : [])) }));
  return { subject, files, names: words ? names : [], type: s.type, small: `${s.name}  ${all.reduce((n, [, f]) => n + f.loc, 0).toLocaleString("en-US")} lines of code` };
}
const face = (n, w, f, t) => `@font-face{font-family:"${n}";font-weight:${w};src:url(data:font/${t};base64,${fs.readFileSync(path.join(SKILL, "fonts", f)).toString("base64")})}`;
const js = (d, f) => fs.readFileSync(path.join(d, f), "utf8");
const html = `<style>${face("Inter Display", 600, "inter-display-600.woff2", "woff2")}${face("Commit Mono", 400, "commit-400.otf", "otf")}${face("Commit Mono", 700, "commit-700.otf", "otf")}</style><canvas></canvas><script>${js(OLD, "drawings.js")}\n${js(OLD, "styles.js")}\n${js(HERE, "contour.js")}</script>`;
fs.mkdirSync(path.join(HERE, "out"), { recursive: true });
const b = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || "/opt/pw-browsers/chromium" }), page = await b.newPage();
page.on("pageerror", (e) => console.error(e)); page.on("console", (m) => console.log(m.text())); await page.setContent(html);
for (const s of subjects.length ? subjects : ["hypher", "redis"]) {
  const placed = await page.evaluate((c) => window.contour(c), config(s));
  fs.writeFileSync(path.join(HERE, "out", `contour-${s}${words ? "-words" : ""}.png`), Buffer.from((await page.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
  console.log(s, placed);
}
await b.close();
