// npm test: the pure tests, then every preset rendered and checked, then the planted bugs, then the packed package installed and run.
// Posters land in test/.out/<preset>/ for a human to look at.
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { buildPage, renderPage } from "../lib/render.mjs";
import { fieldItems } from "../lib/sketch.mjs";
import { BROWSER_NOTE, launchChromium } from "../lib/browser.mjs";
import { runChecks } from "../lib/check.mjs";
import { coverOf } from "../lib/cover-render.mjs";
import { COVER_FRAMES, COVER_GROUNDS, COVER_LAYOUTS, coverLegend } from "../lib/cover.mjs";
import { sheetOf } from "../lib/geometry.mjs";
import { decodePng } from "../lib/png.mjs";
import { PLATES } from "../lib/plates/index.mjs";
import { plateOf } from "../lib/plate-render.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOLS = path.join(HERE, "..");
const OUT = path.join(HERE, ".out");
const VYO = path.join(TOOLS, "vyo.mjs");
const PRESETS = fs.readdirSync(path.join(TOOLS, "presets")).filter((f) => f.endsWith(".json")).map((f) => f.slice(0, -5)).sort();

const pure = spawnSync(process.execPath, ["--test", ...["scan", "spec", "geometry", "parts", "fields", "band", "check", "sketch", "shape", "place", "rings", "shape-relief", "docs", "init", "recent", "png", "cover", "plate", "luminous", "contour-motion", "git", "tiles"].map((t) => path.join(HERE, `${t}.test.mjs`))], { stdio: "inherit" });

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });
const factsFile = path.join(OUT, "recipe-facts.json");
const vyo = (...args) => spawnSync(process.execPath, [VYO, ...args], { encoding: "utf8" });
const scan = vyo("scan", path.join(HERE, "fixtures", "recipe"), "--out", factsFile);
if (scan.status !== 0) {
  console.error(scan.stderr);
  process.exit(1);
}
const hash = JSON.parse(fs.readFileSync(factsFile, "utf8")).hash;
// The relief jar on the dark sheet is a test fixture, not a preset: in the presets it was the light jar's twin.
const preset = (id) => ({ ...JSON.parse(fs.readFileSync(id === "relief-jar" ? path.join(HERE, "fixtures", "relief-jar.json") : path.join(TOOLS, "presets", `${id}.json`), "utf8")), facts: hash });

let failed = 0;
const result = (ok, name, detail) => {
  console.log(`${ok ? "ok" : "not ok"} - ${name}`);
  if (!ok) {
    failed++;
    console.log(detail.replace(/^/gm, "    "));
  }
};

for (const id of [...PRESETS, "relief-jar"]) {
  const dir = path.join(OUT, id);
  fs.mkdirSync(dir, { recursive: true });
  const specFile = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(specFile, JSON.stringify(preset(id), null, 2));
  const r = vyo("render", specFile, "--facts", factsFile);
  result(r.status === 0 && /^PASS$/m.test(r.stdout) && !/^✗/m.test(r.stderr), `preset ${id} renders and passes every check`, r.stdout + r.stderr);
  const thumb = path.join(dir, "recipe-poster-thumb.png");
  const wh = fs.existsSync(thumb) ? [fs.readFileSync(thumb).readUInt32BE(16), fs.readFileSync(thumb).readUInt32BE(20)] : [];
  result(wh[0] === 280 && wh[1] === 396 && r.stdout.includes(thumb), `preset ${id} writes a 280x396 thumb and prints it`, `${wh}\n${r.stdout}`);
}

const fill = (id, shape, words, extra = {}) => ({ kind: "fill", id, ...shape, words, tone: "mid", ...extra });
const PLANTED = [
  ["a file path", "hourglass", (s) => (s.notes[0].text = "Saved by lib/plan/save.ts each week."), /^✗ spec: notes\[0\]\.text: a file path/m],
  ["jargon", "eye", (s) => (s.headline = "Your recipes behind one API."), /^✗ spec: headline: jargon: "api"/m],
  ["a hot word not in the figure", "ribbon", (s) => (s.hot = "breakfast"), /^✗ spec: hot: "breakfast" must be in a fill region's words/m],
  ["a fourth note", "hourglass", (s) => s.notes.push({ title: "More", text: "One more note." }), /^✗ spec: notes: 4 notes; use 2 or 3/m],
  ["a stale facts hash", "warm-start", (s) => (s.facts = "000000000000"), /^✗ facts-hash: spec\.facts is 000000000000 but facts\.json is /m],
  ["a note that runs into the bottom line", "eye", (s) => (s.notes[1].text = "Plain words that keep going. ".repeat(8).slice(0, 220).replace(/ /g, "")), /^✗ blocks-(apart|inside): /m],
  ["an accent equal to the ink, so ink reads as hot without data-hot", "hourglass", (s) => (s.accent = "#161616"), /^✗ hot-tagged: .+ is in the accent colour without data-hot/m],
  [
    "two overlapping paths",
    "hourglass",
    (s) => s.figure.regions.push(fill("pile", { path: "M 300 200 H 540 V 400 H 300 Z" }, ["recipes", "cravings"])),
    /^✗ regions-apart: regions inputs and pile touch at y \d+/m,
  ],
  ["a 30px path", "hourglass", (s) => s.figure.regions.push(fill("sliver", { path: "M 600 760 H 780 V 790 H 600 Z" }, ["recipes", "cravings"])), /^✗ region-size: region sliver has \d rows; it needs at least 4/m],
  [
    "one tiny region",
    "hourglass",
    (s) => (s.figure.regions = [fill("dot", { ellipse: { cx: 420, cy: 620, rx: 90, ry: 60 } }, ["recipes", "cravings", "leftovers"])]),
    /^✗ silhouette: the figure covers \d+% of the sheet above the footer; it needs 15%/m,
  ],
  [
    "14 long words in a small path",
    "hourglass",
    (s) => (s.figure.regions[1] = fill("outputs", { ellipse: { cx: 420, cy: 760, rx: 200, ry: 70 } }, Array.from({ length: 14 }, (_, i) => `weeknight dinner ${"abcdefghijklmn"[i]}`))),
    /^✗ words-drawn: region outputs: "weeknight dinner [a-n]" never drawn; shorten the list or enlarge the path/m,
  ],
  ["an aside placed on a dots line", "warm-start", (s) => s.figure.texts.push({ role: "aside", id: "stray", text: "Plan once.", x: 200, y: 120, w: 160 }), /^✗ blocks-apart: (stray overlaps the dots line "PLAN"|the dots line "PLAN" overlaps stray)/m],
  [
    "a box with a slanted top",
    "hourglass",
    (s) => (s.figure.regions[1] = fill("outputs", { polygon: [[100, 640], [740, 600], [740, 860], [100, 860]] }, ["lists", "dinners", "the plan"])),
    /^✗ row-variety: region outputs is a box; a silhouette changes width along its whole height/m,
  ],
  ["a region below the footer", "hourglass", (s) => (s.figure.regions[1].profile.at(-1)[0] = 950), /^✗ path: region outputs reaches 66px below the footer; move it up by 66$/m],
  [
    "a text block over a field's foothill",
    "terrain",
    (s) => s.figure.texts.push({ role: "paragraph", id: "lid", text: "Plan once and eat well.", x: 40, y: 1140, w: 110 }),
    /^✗ field-parts: region terrain: part "page frame" \(area:app\) is never drawn; move the text blocks that cover it$/m,
  ],
  ["an accent that names no part", "terrain", (s) => (s.figure.regions[0].accent = "area:nowhere"), /^✗ field-parts: region terrain: accent area:nowhere names no part/m],
  ["a loose poster with no legend", "wave", (s) => (s.figure.texts = s.figure.texts.filter((t) => t.role !== "legend")), /^✗ spec: figure\.texts: 0 legends; use exactly 1$/m],
  [
    "a legend without the accent part's name",
    "river",
    (s) => (s.figure.texts.find((t) => t.role === "legend").text = "Each stream is a part of Pantry, as thick as its code; streams merge where they use each other."),
    /^✗ legend: must say what the picture encodes; name the accent part \("the plan"\) and the measure \("merge" or "join" or "flow"\)$/m,
  ],
  ["a record line with no commit", "terrain", (s) => delete s.product.commit, /^✗ record: the record line has no commit; set product\.commit to the short hash/m],
  ["a fits without the field's keyword", "wave", (s) => (s.figure.regions[0].fits = "Pantry as a band of its own parts."), /^✗ fits: region wave: fits must say why a wave matches the product's story; use "travel" or "flow" or "hand" or "move"$/m],
  [
    "a shape whose first stratum falls in a stem too narrow for its name",
    "shape",
    (s) => (s.figure.regions[0].shape = { ops: [{ add: "rect", at: [0, 0], size: [6, 120] }, { add: "rect", at: [-40, 120], size: [84, 60], round: 10 }], fit: { h: 0.8 } }),
    /^✗ shape-name: part "saved recipes" never shows its whole name: its stratum's widest run of type is \d+px and the name needs \d+px; widen the shape where the stratum falls/m,
  ],
  ["a legend placed on the shape", "shape", (s) => Object.assign(s.figure.texts.find((t) => t.role === "legend"), { x: 300, y: 600 }), /^✗ shape-room: the legend \(\d+ by \d+ at \d+,\d+\) sits on the shape or within 16px of it; move it into the top-(left|right) corner/m],
  ["a shape that paints nothing", "shape", (s) => s.figure.regions[0].shape.ops.push({ cut: "rect", at: [-50, -50], size: [300, 300] }), /^✗ spec: figure\.regions\[0\]\.shape: the ops paint nothing on the sheet/m],
];

// A drawn shape's flaws are warnings: the poster still renders, and the agent weighs the `!` line.
const jarShape = () => preset("shape").figure.regions[0].shape;
const SHAPE_WARNINGS = [
  ["a hairline handle", (s) => s.ops.push({ add: "capsule", from: [96, 60], to: [130, 40], r: 0.6 }), /^! shape-thin: the shape is \d+px thick near \d+,\d+; under 18px it is a hairline at thumbnail size, so make that feature at least 18px thick or remove it$/m],
  ["a tiny jar", (s) => (s.fit = { h: 0.3, cx: 0.52, cy: 0.64 }), /^! shape-cover: the shape covers 7% of the sheet; it needs 18% to read as the picture, so scale it up 1\.\d+x \(set fit\.h to 0\.\d+, it is 0\.3\) or draw it fatter$/m],
];
const RINGS_WARNINGS = [
  ["a thin bar in rings", { ops: [{ add: "rect", at: [0, 0], size: [100, 12], round: 4 }], fit: { w: 0.9 } }, /^! shape-rings: the shape is \d+px across at its thickest, room for \d rings of 7px; its 12 parts need about 18, so draw it fatter/m],
  ["a bar of rings turned 45 degrees", { ops: [{ add: "rect", at: [0, 0], size: [40, 100], round: 2 }], rotate: 45, fit: { h: 0.7 } }, /^! shape-upright: part "[a-z ]+" never reads upright: none of its \d+ names leans under 30 degrees/m],
];
for (const [name, shape, expect] of RINGS_WARNINGS) {
  const spec = preset("shape-rings");
  spec.figure.regions[0].shape = shape;
  const file = path.join(OUT, "planted-rings.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(expect.test(r.stderr), `planted rings flaw (${name}) warns with ${expect}`, `exit ${r.status}\n${r.stderr}`);
}

for (const [name, mutate, expect] of SHAPE_WARNINGS) {
  const spec = preset("shape");
  const shape = jarShape();
  mutate(shape);
  spec.figure.regions[0].shape = shape;
  const file = path.join(OUT, "planted-shape.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(expect.test(r.stderr), `planted shape flaw (${name}) warns with ${expect}`, `exit ${r.status}\n${r.stderr}`);
}

// A relief's flaws, through the CLI: a form turned away from the light, and an accent stratum too thin to see.
const RELIEF_WARNINGS = [
  ["every face dim", (r) => r.shape.ops.forEach((o) => o.add && (o.face = "dim")), /^! shape-tone: at thumbnail size the relief's lit side reaches \d+\.\d% of the ink's contrast \(90th percentile\); it needs 25\.0% to stand off the sheet, so turn a dim face to lit or drop its face$/m],
  ["a flat strip", (r) => (r.shape = { ops: [{ add: "rect", at: [0, 0], size: [100, 40] }], fit: { w: 0.95 } }), /^! shape-accent: the accent stratum "the plan" is \d+px thick at its thickest; it needs 40px to show in the thumbnail, so turn the strata \(strata\.angle\) to cut across the shape's narrow side/m],
];
for (const [name, mutate, expect] of RELIEF_WARNINGS) {
  const spec = preset("relief-jar");
  mutate(spec.figure.regions[0]);
  const file = path.join(OUT, "planted-relief.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(expect.test(r.stderr), `planted relief flaw (${name}) warns with ${expect}`, `exit ${r.status}\n${r.stderr}`);
}

for (const [name, id, mutate, expect] of PLANTED) {
  const spec = preset(id);
  mutate(spec);
  const file = path.join(OUT, "planted.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(r.status === 1 && expect.test(r.stderr), `planted bug (${name}) fails with ${expect}`, `exit ${r.status}\n${r.stderr}`);
}

{
  const spec = preset("warm-start");
  spec.notBuilt = ["a", "b", "c", "d", "e", "f"].map((c) => `${c} weekly summary email to people`);
  const file = path.join(OUT, "long-not-built.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(r.status === 0 && !/^✗/m.test(r.stderr), "six 32-character not-built items render on their own lines and pass", `exit ${r.status}\n${r.stderr}`);
}

{
  const spec = preset("hourglass");
  spec.figure.regions.push(fill("post", { polygon: [[690, 380], [780, 380], [780, 500], [690, 500]] }, ["recipes", "cravings"]));
  const file = path.join(OUT, "column.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(/^! thin-region: region post reads as a column; widen it or make it part of the main silhouette/m.test(r.stderr), "a 90px-wide column warns thin-region", `exit ${r.status}\n${r.stderr}`);
}

// Given the same text blocks, the sketch and the browser must fit the same letters
// on every field row and place them within 2px of each other.
const facts = JSON.parse(fs.readFileSync(factsFile, "utf8"));
for (const id of PRESETS.filter((p) => preset(p).frame !== "cover" && preset(p).figure.regions.some((r) => r.kind === "field"))) {
  const spec = preset(id);
  const page = await renderPage({ html: buildPage(spec, facts), base: path.join(OUT, `${id}-twin`), png: false, pdf: false });
  const blocks = page.blocks
    .filter((b) => (b.role && b.role !== "mark") || b.name === "record")
    .map((b) => (b.name === "record" ? { ...b.rect, record: true } : b.rect));
  const node = spec.figure.regions.flatMap((r) => fieldItems(spec, r, facts, blocks));
  const far = node.filter((n, i) => {
    if (page.rows[i]?.text !== n.text) return true;
    const r = page.rows[i].rect;
    return Math.abs(r.left - n.x) > 2 || Math.abs(r.top - n.y) > 2 || Math.abs(r.right - (n.x + n.width)) > 2;
  });
  result(node.length === page.rows.length && !far.length, `${id}: the sketch and the page place the same ${node.length} rows within 2px`, `node ${node.length} rows, page ${page.rows.length}; first apart: ${JSON.stringify(far[0])} vs ${JSON.stringify(page.rows[node.indexOf(far[0])])}`);
}

// A halo drawn line by line covered the y of "type" with the stroke of "The" below it; text-clear must see that.
{
  const spec = preset("river");
  const html = buildPage(spec, facts);
  const stroked = html.replace("[data-role] { z-index: 2 }", "[data-role] { z-index: 2; -webkit-text-stroke: 12px var(--paper); paint-order: stroke fill }");
  const covered = async (h) => runChecks("page", { spec, facts, presets: {}, page: await renderPage({ html: h, base: path.join(OUT, "halo"), png: false, pdf: false }) }).filter((f) => f.id === "text-clear");
  const [now, then] = [await covered(html), await covered(stroked)];
  result(stroked !== html && !now.length && /^\d+ px of the (legend|paragraph)'s letters are painted over near \d+,\d+;/.test(then[0]?.message ?? ""), "text-clear passes the halo and catches a stroke that covers the line above", `now ${JSON.stringify(now)}\nthen ${JSON.stringify(then)}`);
}

{
  const spec = preset("cover");
  spec.product.name = "Community Kitchen Guide";
  const page = await renderPage({ html: buildPage(spec, facts), base: path.join(OUT, "long-cover"), png: false, pdf: false });
  const box = (name) => page.blocks.find((b) => b.name === name).rect;
  result(box("headline").left >= box("record").right + 8, "long cover records clear the headline", JSON.stringify(page.blocks));
  box("headline").left = box("record").left;
  result(runChecks("page", { spec, facts, presets: {}, page }).some((f) => f.id === "blocks-apart"), "covers reject colliding text", JSON.stringify(page.blocks));
}

const emptyFacts = path.join(OUT, "empty-facts.json");
vyo("scan", path.join(HERE, "fixtures", "empty"), "--out", emptyFacts);
{
  const r = vyo("compose", emptyFacts, "--frame", "loose", "--out", path.join(OUT, "empty-field.json"));
  result(r.status === 1 && /^✗ no parts to draw; the scan found no code\. Compose a fill poster instead: vyo compose .+ --from <preset>/m.test(r.stderr) && !fs.existsSync(path.join(OUT, "empty-field.json")), "compose refuses a field when the scan found no code", `exit ${r.status}\n${r.stderr}`);
}
{
  const spec = { ...preset("hourglass"), facts: JSON.parse(fs.readFileSync(emptyFacts, "utf8")).hash };
  const file = path.join(OUT, "empty.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", emptyFacts);
  result(r.status === 0 && /^! facts-empty: no application facts/m.test(r.stderr), "an app with no facts still renders, with a warning", `exit ${r.status}\n${r.stderr}`);
}

{
  const file = path.join(OUT, "no-browser.json");
  fs.writeFileSync(file, JSON.stringify(preset("wave"), null, 2));
  const r = spawnSync(process.execPath, [VYO, "render", file, "--facts", factsFile], { encoding: "utf8", env: { ...process.env, VYO_CHROMIUM: path.join(OUT, "no-such-chromium") } });
  result(r.status === 1 && r.stderr === `✗ ${BROWSER_NOTE}\n` && !fs.existsSync(path.join(OUT, "recipe-poster.png")), "render with no browser prints the browser note and exits 1", `exit ${r.status}\n${r.stderr}`);
}

{
  const spec = preset("terrain");
  spec.figure.regions[0].accent = "area:nowhere";
  const file = path.join(OUT, "render-fails.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("render", file, "--facts", factsFile);
  const last = r.stderr.trimEnd().split("\n").at(-1);
  result(
    r.status === 1 && /^Wrote, with failures: /m.test(r.stdout) && /^POSTER NOT FINISHED: fix the 1 ✗ line above, then run vyo render again\./.test(last),
    "a render with a failing check exits 1 and ends on a line that says the poster is not finished",
    `exit ${r.status}\n${r.stdout}\n${r.stderr}`,
  );
}
{
  const spec = preset("wave");
  spec.figure.texts = spec.figure.texts.filter((t) => t.role !== "legend");
  const file = path.join(OUT, "render-spec-fails.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = spawnSync(process.execPath, [VYO, "render", file, "--facts", factsFile], { encoding: "utf8", env: { ...process.env, VYO_CHROMIUM: path.join(OUT, "no-such-chromium") } });
  result(r.status === 1 && !r.stdout.includes("Wrote") && /^POSTER NOT FINISHED: fix the 1 ✗ line above/.test(r.stderr.trimEnd().split("\n").at(-1)), "a failing spec exits 1 with a nonexistent VYO_CHROMIUM and ends on the not-finished line", `exit ${r.status}\n${r.stderr}`);
}

{
  const file = path.join(OUT, "no-motion.json");
  fs.writeFileSync(file, JSON.stringify(preset("signal-wave"), null, 2));
  const r = vyo("render", file, "--facts", factsFile, "--gif", "--no-png", "--no-pdf");
  result(r.status === 1 && /^✗ render --gif needs motion on the spec: \{ kind, frames, fps \}$/m.test(r.stderr), "render --gif without motion fails", `exit ${r.status}\n${r.stderr}`);
}

{
  const dir = path.join(OUT, "gif-no-ffmpeg");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify({ ...preset("signal-paper"), motion: { kind: "wipe", frames: 8, fps: 8 } }, null, 2));
  const r = spawnSync(process.execPath, [VYO, "render", file, "--facts", factsFile, "--gif", "--no-pdf"], { encoding: "utf8", env: { ...process.env, PATH: dir } });
  result(r.status === 1 && /^✗ render --gif needs ffmpeg on PATH/m.test(r.stderr) && fs.existsSync(path.join(dir, "recipe-poster.png")), "render --gif without ffmpeg writes the PNG, then fails with one line", `exit ${r.status}\n${r.stderr}`);
}

for (const kind of ["resolve", "wipe"]) {
  const dir = path.join(OUT, `still-${kind}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify({ ...preset("signal-paper"), motion: { kind, frames: 8, fps: 8 } }, null, 2));
  const r = vyo("render", file, "--facts", factsFile, "--no-pdf");
  result(r.status === 0 && /^PASS$/m.test(r.stdout), `a spec with ${kind} motion renders its still as the finished poster`, `exit ${r.status}\n${r.stdout}${r.stderr}`);
}
{
  const spec = { ...preset("terrain"), motion: { kind: "resolve", frames: 8, fps: 8 } };
  const html = buildPage(spec, facts);
  const browser = await launchChromium();
  try {
    const page = await browser.newPage({ viewport: { width: 840, height: 1188 } });
    await page.setContent(html, { waitUntil: "load" });
    await page.waitForFunction(() => window.drawn === true, null, { timeout: 60000 });
    const opacities = () => page.evaluate(() => [...document.querySelectorAll(".row")].map((el) => Number(getComputedStyle(el).opacity)));
    const initial = await opacities();
    await page.evaluate(() => window.applyMotion(0.5));
    await page.evaluate(() => window.applyMotion(1));
    const final = await opacities();
    const shaded = initial.some((a) => a > 0 && a < 0.95);
    const preserved = initial.length > 0 && initial.length === final.length && initial.every((a, i) => Math.abs(a - final[i]) < 1e-4);
    result(shaded && preserved, "resolve motion preserves terrain per-row shading opacity on the final frame", `shaded=${shaded}, initial=${JSON.stringify(initial.slice(0, 8))}, final=${JSON.stringify(final.slice(0, 8))}`);
  } finally {
    await browser.close();
  }
}

// The cover: its loop through render --gif, the page's still against the sketch's, and planted flaws.
{
  const dir = path.join(OUT, "cover-loop");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify(preset("cover"), null, 2));
  const r = vyo("render", file, "--facts", factsFile, "--gif", "--no-pdf");
  const gif = path.join(dir, "recipe-poster.gif");
  const size = fs.existsSync(gif) ? fs.statSync(gif).size : 0;
  const probe = size ? spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v:0", "-show_entries", "stream=nb_read_frames", "-of", "csv=p=0", gif], { encoding: "utf8" }) : null;
  const frames = probe ? Number(probe.stdout.trim()) : 0;
  result(r.status === 0 && /^PASS$/m.test(r.stdout) && size > 0 && size < 8e6 && frames === COVER_FRAMES / 2 && fs.existsSync(path.join(dir, "recipe-poster.mp4")), "the cover preset renders its loop with --gif: every frame passes, a GIF of 84 frames under 8 MB, and an MP4", `exit ${r.status}, ${size} bytes, ${frames} frames\n${r.stdout}${r.stderr}`);
}
{
  const spec = preset("cover");
  const page = await renderPage({ html: buildPage(spec, facts), base: path.join(OUT, "cover-twin"), png: false, pdf: false });
  const node = coverOf(spec, facts).still;
  const same = ["frame", "shares", "whole", "letters", "accentCells"].every((k) => JSON.stringify(page.cover?.report?.[k]) === JSON.stringify(node[k]));
  result(same && page.cover.shown === node.frame && !runChecks("page", { spec, facts, presets: {}, page }).length, "the cover's page draws the still the sketch measures, cell for cell, and passes every page check", `page ${JSON.stringify(page.cover?.report)}\nnode ${JSON.stringify(node)}`);
}
// The xerox look's highlighter marks sit on the words they mark, in every layout: the commit hash in the record and
// the accent's name in the legend, one mark per line the name falls on. The page's own text ranges are the truth.
// "Jar" makes the hash's line shorter than the record's widest, so a right-aligned record moves it.
{
  const browser = await launchChromium();
  try {
    for (const [layout, name] of COVER_LAYOUTS.flatMap((l) => [[l, "Pantry"], [l, "Jar"]])) {
      const base = preset("cover");
      const spec = { ...base, product: { ...base.product, name }, look: "xerox", layout, motion: { kind: "copier" } };
      const { model } = coverOf(spec, facts);
      const page = await browser.newPage({ viewport: sheetOf(spec.format ?? "poster") });
      await page.setContent(buildPage(spec, facts), { waitUntil: "load" });
      const { markers, words } = await page.evaluate(([commit, accent]) => {
        const ranges = (block, needle) => {
          const node = document.querySelector(`[data-block="${block}"]`).firstChild;
          const at = node.textContent.replace(/\n/g, " ").toLowerCase().indexOf(needle.toLowerCase());
          if (at < 0) return [];
          const r = document.createRange();
          r.setStart(node, at);
          r.setEnd(node, at + needle.length);
          return [...r.getClientRects()].filter((q) => q.width > 0).map((q) => ({ x: q.left, y: q.top, w: q.width, h: q.height }));
        };
        return { markers: JSON.parse(document.getElementById("figure").textContent).markers, words: [...ranges("record", commit), ...ranges("legend", accent)] };
      }, [spec.product.commit, model.parts[model.hot].name]);
      await page.close();
      const off = words.filter((t, i) => {
        const m = markers[i];
        const over = m && Math.min(m.y + m.h, t.y + t.h) - Math.max(m.y, t.y);
        return !m || m.x > t.x + 0.5 || m.x + m.w < t.x + t.w - 0.5 || over < 0.8 * t.h;
      });
      result(words.length >= 2 && markers.length === words.length && !off.length, `xerox ${layout} (${name}): each highlighter mark covers the commit hash or the accent's name on its line`, `words ${JSON.stringify(words)}\nmarkers ${JSON.stringify(markers)}`);
    }
  } finally {
    await browser.close();
  }
}
// The xerox look's spot plate shows in the finished PNG, in every layout: each highlighter mark and the archive
// stamp read in the accent, nothing the layout lays over the canvas (a macro plaque) hides them, and the stamp
// passes the page checks, so it prints over no text block. Judged on luminance: on navy the accent sits apart from
// both the paper and the ink.
for (const layout of COVER_LAYOUTS) {
  const spec = { ...preset("cover"), look: "xerox", layout, series: "3/12", motion: { kind: "copier" } };
  const base = path.join(OUT, "xerox-spot", layout);
  const html = buildPage(spec, facts);
  const page = await renderPage({ html, base, pdf: false });
  const { markers } = JSON.parse(html.match(/<script type="application\/json" id="figure">(.*?)<\/script>/s)[1]);
  const png = decodePng(fs.readFileSync(`${base}.png`));
  const G = COVER_GROUNDS[spec.ground];
  const lum = (hex) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16)); return 0.299 * r + 0.587 * g + 0.114 * b; };
  const hot = lum(G.accent);
  // The share of a sheet-px rect's pixels (at 2x) that print in the accent.
  const accentShare = (r) => {
    let n = 0;
    let on = 0;
    for (let y = Math.max(0, Math.round(r.top * 2)); y < Math.min(png.height, Math.round(r.bottom * 2)); y++)
      for (let x = Math.max(0, Math.round(r.left * 2)); x < Math.min(png.width, Math.round(r.right * 2)); x++, n++) if (Math.abs(png.gray[y * png.width + x] - hot) < 22) on++;
    return n ? on / n : 0;
  };
  const marks = markers.map((m) => accentShare({ left: m.x, top: m.y, right: m.x + m.w, bottom: m.y + m.h }));
  const stamp = page.cover?.stamp ? accentShare(page.cover.stamp) : 0;
  const apart = Math.abs(hot - lum(G.ground)) > 50 && Math.abs(hot - lum(G.ink)) > 50;
  const fails = runChecks("page", { spec, facts, presets: {}, page }).filter((f) => f.level === "fail");
  result(
    apart && marks.length >= 2 && marks.every((s) => s > 0.3) && stamp > 0.1 && !fails.length,
    `xerox ${layout}: every highlighter mark and the archive stamp print in the accent on the finished cover, and the stamp keeps clear of the text`,
    `accent share under each mark ${marks.map((s) => s.toFixed(2))}, in the stamp's box ${stamp.toFixed(3)}\n${fails.map((f) => `${f.id}: ${f.message}`).join("\n")}`,
  );
}
// Every macro plaque holds the words set on it, in each look's own type: xerox and spin set the headline and legend
// in other faces than living, so a plaque sized from one face's measure lets another's letters run past it.
for (const look of ["living", "xerox", "spin"]) {
  const spec = { ...preset("cover"), look, layout: "macro", ...(look === "xerox" ? { motion: { kind: "copier" } } : {}) };
  const page = await renderPage({ html: buildPage(spec, facts), base: path.join(OUT, "macro-cards", look), png: false, pdf: false });
  const found = runChecks("page", { spec, facts, presets: {}, page }).filter((f) => f.id === "cards-hold");
  result(page.cards.length === 3 && !found.length, `${look} macro: every plaque holds the text set on it`, found.map((f) => f.message).join("\n"));
}
const COVER_GROUNDS_LIST =Object.keys(COVER_GROUNDS).map((g) => `"${g}"`).join(", ");
const COVER_PLANTED = [
  ["a free colour for the ground", (s) => (s.ground = "#14281F"), new RegExp(`^✗ spec: ground: "#14281F" is not a ground; a free colour is not offered; use ${COVER_GROUNDS_LIST}$`, "m")],
  ["an accent that names no part", (s) => (s.figure.regions[0].accent = "area:nowhere"), /^✗ cover-accent: the accent area:nowhere names no part, so nothing prints in orange; put the accent on /m],
  ["a form as thin as a pole", (s) => (s.figure.regions[0].shape = { ops: [{ add: "rect", at: [0, 0], size: [6, 100] }] }), /^✗ cover-names: "[a-z ]+" \(\d+% of the code\) never prints its whole name in the still, frame \d+; at \d+ characters it does not fit its stratum there, so shorten it to \d+ characters or fewer$/m],
];
for (const [name, mutate, expect] of COVER_PLANTED) {
  const spec = preset("cover");
  mutate(spec);
  const file = path.join(OUT, "planted-cover.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("check", file, "--facts", factsFile);
  result(r.status === 1 && expect.test(r.stderr), `planted cover flaw (${name}) fails with ${expect}`, `exit ${r.status}\n${r.stderr}`);
}

// Gallery plates (topo, blueprint) and v2 studio + editorial cover end-to-end in Chromium.
const coverBase = preset("cover");
const plateSpec = (plate, ground, layout) => ({
  version: 3,
  frame: "plate",
  facts: hash,
  product: { ...coverBase.product },
  ground,
  layout,
  headline: coverBase.headline,
  figure: {
    regions: [{
      kind: "plate",
      id: plate,
      plate,
      accent: coverBase.figure.regions[0].accent,
      names: { ...coverBase.figure.regions[0].names },
    }],
    texts: [{ role: "legend", id: "legend", text: PLATES[plate].legend(coverBase.product.name, "screens", COVER_GROUNDS[ground].colorName) }],
  },
  motion: { kind: PLATES[plate].motion },
});

for (const [plate, ground, layout] of [
  ["topo", "carbon", "blueprint"],
  ["blueprint", "abyss", "blueprint"],
  // Macro's box runs past the sheet on every side: the labels must still land on it, clear of the corner cards.
  ["topo", "carbon", "macro"],
]) {
  const dir = path.join(OUT, `plate-${plate}-${layout}`);
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify(plateSpec(plate, ground, layout), null, 2));
  const r = vyo("render", file, "--facts", factsFile);
  result(r.status === 0 && /^PASS$/m.test(r.stdout) && !/^✗/m.test(r.stderr), `plate ${plate} (${ground}/${layout}) renders and passes every check`, r.stdout + r.stderr);
  const thumb = path.join(dir, "recipe-poster-thumb.png");
  const wh = fs.existsSync(thumb) ? [fs.readFileSync(thumb).readUInt32BE(16), fs.readFileSync(thumb).readUInt32BE(20)] : [];
  result(wh[0] === 280 && wh[1] === 396 && r.stdout.includes(thumb), `plate ${plate} (${layout}) writes a 280x396 thumb and prints it`, `${wh}\n${r.stdout}`);
}

// A plate's page draws from the figure JSON Node embeds in it, and the checks judge what the page measures. A flaw
// planted in that JSON shows a check catches what the canvas drew, not what Node meant it to draw.
const plantFigure = (html, mutate) =>
  html.replace(/(<script type="application\/json" id="figure">)([\s\S]*?)(<\/script>)/, (_, open, body, close) => {
    const F = JSON.parse(body);
    mutate(F);
    return open + JSON.stringify(F).replace(/</g, "\\u003c") + close;
  });
const plateFindings = async (spec, html, name, ids) =>
  runChecks("page", { spec, facts, presets: {}, page: await renderPage({ html, base: path.join(OUT, name), png: false, pdf: false }) }).filter((f) => ids.includes(f.id));
const reEscape = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
{
  const spec = plateSpec("topo", "carbon", "blueprint");
  const drop = plateOf(spec, facts).parts.find((p) => !p.hot);
  const html = buildPage(spec, facts);
  const planted = plantFigure(html, (F) => {
    F.data.contours = F.data.contours.filter((c) => c.partId !== drop.id);
    F.data.summits = F.data.summits.filter((s) => s.partId !== drop.id);
  });
  const [now, then] = [await plateFindings(spec, html, "plate-parts-honest", ["plate-parts"]), await plateFindings(spec, planted, "plate-parts-planted", ["plate-parts"])];
  const want = new RegExp(`^region topo: the plate represents \\d+ of \\d+ parts; "${reEscape(drop.name)}" \\(${reEscape(drop.id)}\\) draws nothing on the sheet`);
  result(planted !== html && !now.length && then.length === 1 && want.test(then[0].message), `planted plate flaw (a part whose contours are never drawn) fails plate-parts with ${want}`, `now ${JSON.stringify(now)}\nthen ${JSON.stringify(then)}`);
}
{
  // Summit labels near the right edge and inside the record card: honest placeLabel rescues both, while removing the
  // safe margin and card boxes lets one run off the sheet and the other sit under the record card.
  const spec = plateSpec("topo", "carbon", "macro");
  const nudge = (F) => {
    const rec = F.cards[1];
    F.data.summits[0] = { ...F.data.summits[0], x: 830, y: 500 };
    F.data.summits[1] = { ...F.data.summits[1], x: rec.x + 12, y: rec.y + rec.h * 0.5 };
  };
  const html = plantFigure(buildPage(spec, facts), nudge);
  const planted = plantFigure(html, (F) => {
    F.margin = -100;
    F.cards = [];
  });
  const ids = ["blocks-inside", "blocks-apart"];
  const [now, then] = [await plateFindings(spec, html, "plate-labels-honest", ids), await plateFindings(spec, planted, "plate-labels-planted", ids)];
  const off = then.some((f) => f.id === "blocks-inside" && /^the plate label "[^"]+" runs off the sheet \(its right edge at \d+px, the sheet's at 840px\); the plate places its labels itself/.test(f.message));
  const under = then.some((f) => f.id === "blocks-apart" && /^the plate label "[^"]+" sits under the record card or within 8px of it; the plate places its labels itself/.test(f.message));
  result(planted !== html && !now.length && off && under, "planted plate flaw (labels pushed off the sheet and under the record card) fails blocks-inside and blocks-apart", `now ${JSON.stringify(now)}\nthen ${JSON.stringify(then)}`);
}
{
  // A blueprint chamber's header as it was before the fix: drawn in the header whether or not it fits, and cut there.
  // The figure gives the narrowest chamber a long name; the page's script is planted with a fitter that never
  // measures, so the name is drawn where it does not fit and the canvas clips it.
  const spec = { ...plateSpec("blueprint", "abyss", "editorial"), format: "og" };
  const longName = (F) => {
    const c = F.data.chambers.reduce((a, b) => (b.w < a.w ? b : a));
    c.partName = `${c.partName} and every screen`;
    return c.partName;
  };
  let name = "";
  const html = plantFigure(buildPage(spec, facts), (F) => (name = longName(F)));
  const planted = html.replace("const fits = (r, space) => r.left", "const fits = () => true;\n  const measured = (r, space) => r.left");
  const ids = ["labels-whole"];
  const [now, then] = [await plateFindings(spec, html, "plate-header-honest", ids), await plateFindings(spec, planted, "plate-header-planted", ids)];
  const want = new RegExp(`^the plate label "${reEscape(name.toLowerCase())}[^"]*" needs \\d+px but has \\d+px, so the canvas cuts it to \\d+px; every name prints whole`);
  result(planted !== html && !now.length && then.some((f) => want.test(f.message)), `planted plate flaw (a long chamber name drawn where it does not fit) fails labels-whole with ${want}`, `now ${JSON.stringify(now)}\nthen ${JSON.stringify(then)}`);
}
{
  // A chamber no placement fits: shrunk to a speck and walled in by a card, so its name has nowhere to go. The page
  // must say it drew the part unnamed, and labels-whole must fail it rather than pass a part no one can identify.
  const spec = { ...plateSpec("blueprint", "abyss", "editorial"), format: "og" };
  let drop = null;
  const planted = plantFigure(buildPage(spec, facts), (F) => {
    const c = F.data.chambers.reduce((a, b) => (b.w < a.w ? b : a));
    Object.assign(c, { w: 4, h: 4, cells: [] });
    F.cards = [...(F.cards ?? []), { x: c.x - 80, y: c.y - 40, w: 164, h: 84 }];
    drop = c;
  });
  const then = await plateFindings(spec, planted, "plate-unnamed-planted", ["labels-whole"]);
  const want = new RegExp(`^the plate draws "${reEscape(String(drop.partName).toLowerCase())}" \\(${reEscape(drop.partId)}\\) with no name: no placement fits it`);
  result(then.some((f) => want.test(f.message)), `planted plate flaw (a chamber no placement fits) fails labels-whole with ${want}`, `then ${JSON.stringify(then)}`);
}
{
  const dir = path.join(OUT, "plate-topo-gif");
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify(plateSpec("topo", "carbon", "blueprint"), null, 2));
  const r = vyo("render", file, "--facts", factsFile, "--gif", "--no-pdf");
  const gif = path.join(dir, "recipe-poster.gif");
  const mp4 = path.join(dir, "recipe-poster.mp4");
  const gifSize = fs.existsSync(gif) ? fs.statSync(gif).size : 0;
  const mp4Size = fs.existsSync(mp4) ? fs.statSync(mp4).size : 0;
  result(r.status === 0 && /^PASS$/m.test(r.stdout) && !/^✗/m.test(r.stderr) && gifSize > 0 && mp4Size > 0, "plate topo renders with --gif --no-pdf: passes and writes GIF and MP4", `exit ${r.status}, gif=${gifSize}B, mp4=${mp4Size}B\n${r.stdout}${r.stderr}`);
}
{
  const dir = path.join(OUT, "cover-studio-editorial");
  fs.mkdirSync(dir, { recursive: true });
  const spec = { ...preset("cover"), ground: "obsidian", layout: "editorial", finish: "studio" };
  spec.figure.texts[0].text = coverLegend(spec.figure.regions[0], spec.product.name, "screens", spec.ground);
  const file = path.join(dir, "recipe-poster.json");
  fs.writeFileSync(file, JSON.stringify(spec, null, 2));
  const r = vyo("render", file, "--facts", factsFile);
  result(r.status === 0 && /^PASS$/m.test(r.stdout) && !/^✗/m.test(r.stderr), "cover studio + editorial on obsidian renders and passes every check", r.stdout + r.stderr);
}

console.log(failed ? `✗ ${failed} browser test(s) failed` : `browser: ${PRESETS.length} preset posters in ${OUT}, ${PLANTED.length + SHAPE_WARNINGS.length + RINGS_WARNINGS.length + RELIEF_WARNINGS.length + COVER_PLANTED.length} planted bugs caught`);

const pack = spawnSync(process.execPath, ["--test", path.join(HERE, "pack.test.mjs")], { stdio: "inherit" });

if (pure.status !== 0) console.log("✗ the pure tests failed (see above)");
if (pack.status !== 0) console.log("✗ the pack test failed (see above)");
process.exit(failed || pure.status !== 0 || pack.status !== 0 ? 1 : 0);
