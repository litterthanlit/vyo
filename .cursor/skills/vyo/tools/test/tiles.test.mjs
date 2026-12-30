// Tiles, the default poster: the packing's promises over many sizes and seeds, what compose may take from a repo, and
// the refusals an agent meets on the way to a finished poster.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { runChecks } from "../lib/check.mjs";
import { factsHash } from "../lib/hash.mjs";
import { validateSpec } from "../lib/spec.mjs";
import { functionsOf } from "../lib/tiles/functions.mjs";
import { secretAt } from "../lib/tiles/secrets.mjs";
import { esc, tilesOf } from "../lib/tiles/tiles.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const VYO = path.join(HERE, "..", "vyo.mjs");
const WORKED = path.join(HERE, "..", "..", "tiles");
const NAMES = ["leaflet", "nodemailer", "passlib", "tone", "express"];
const vyo = (...args) => spawnSync(process.execPath, [VYO, ...args], { encoding: "utf8" });
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const save = (file, value) => fs.writeFileSync(file, JSON.stringify(value, null, 2));
const tmp = (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-tiles-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
};

/** A repo from `{ path: text }`, scanned. */
function project(t, files) {
  const dir = tmp(t);
  const repo = path.join(dir, "shop");
  for (const [name, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(repo, name)), { recursive: true });
    fs.writeFileSync(path.join(repo, name), text);
  }
  const facts = path.join(dir, "shop-facts.json");
  const scan = vyo("scan", repo, "--out", facts);
  assert.equal(scan.status, 0, scan.stderr);
  const spec = path.join(dir, "shop-poster.json");
  const data = path.join(dir, "shop-tiles.json");
  return { dir, repo, facts, spec, data, compose: (...extra) => vyo("compose", facts, "--repo", repo, "--out", spec, ...extra) };
}
const many = (n, make) => Object.fromEntries(Array.from({ length: n }, (_, i) => make(i)));
const plainFiles = (n) => many(n, (i) => [`src/part${i % 6}/file${i}.js`, `export function step${i}(value) {\n  return value + ${i};\n}\n`.repeat(1 + (i % 7))]);

const BOOK = [{ as: "text", path: "M4 2H16V40H4Z" }, { as: "tiles", path: "M16 2H34V40H16Z" }];
/** The scaffold with its blanks filled, as an agent would leave it. */
function fill(file, change = () => {}) {
  const spec = json(file);
  spec.product.name = "Shop";
  spec.headline = ["Keeps every order", "in one place."];
  Object.assign(spec.figure.regions[0].object, { note: "A ledger, its spine of source and its cover of tiles.", layers: BOOK });
  change(spec);
  save(file, spec);
  return spec;
}

const MARKS = "(){}=+*#:;,!?";
/** A spec and its facts with `count` made-up units in `folders` folders. */
function made(count, object, { seed = 1, folders = 7 } = {}) {
  const units = Array.from({ length: count }, (_, i) => ({ path: `d${i % folders}/f${i}.js`, folder: `d${i % folders}`, lines: Math.ceil(3000 / (i + 1)), mark: MARKS[i % MARKS.length] }));
  const files = Object.fromEntries(units.map((u) => [u.path, { loc: u.lines }]));
  const passage = { file: units[0].path, from: "one", text: "one two (three) four; ".repeat(150) };
  const facts = { hash: "abcdefabcdef", repo: { name: "made" }, files, tiles: { facts: "abcdefabcdef", unit: "file", files: count, lines: units.reduce((n, u) => n + u.lines, 0), passage, units } };
  const spec = {
    version: 3, frame: "tiles", facts: "abcdefabcdef", seed, product: { name: "Made", repo: "made", date: "2026-01-01" }, headline: ["Makes things"], ground: "paper",
    palette: ["pine", "abyss", "straw", "pink", "crimson", "mint", "lilac", "cobalt"],
    figure: { regions: [{ kind: "tiles", id: "tiles", unit: "file", data: "made-tiles.json", object: { note: "A thing.", ...object }, passage: { file: passage.file, from: "one" } }], texts: [{ role: "caption", id: "caption", text: "{count} files, one tile each. Bigger tile, more lines." }] },
  };
  return { spec, facts };
}

/** Judges a layout from scratch, so a fault in the engine's own check cannot hide one in the packer. */
function assertExact({ spec, facts }) {
  const { tiles, grid } = tilesOf(spec, facts);
  const at = new Map();
  assert.deepEqual(tiles.map((t) => t.path).sort(), facts.tiles.units.map((u) => u.path).sort(), "one tile for each unit");
  for (const t of tiles) for (let y = 0; y < t.s; y++) for (let x = 0; x < t.s; x++) {
    const k = `${t.x + x},${t.y + y}`;
    assert.ok(!at.has(k), `no overlap at ${k}`);
    at.set(k, t);
  }
  assert.deepEqual([...at.keys()].sort(), [...grid.tiles.keys()].sort(), "the tiles cover the object and nothing else");
  for (const [k, t] of at) {
    const [x, y] = k.split(",").map(Number);
    for (const o of [at.get(`${x + 1},${y}`), at.get(`${x},${y + 1}`)]) if (o && o !== t) assert.notEqual(o.colour, t.colour, `no two touching tiles match at ${k}`);
  }
  const lines = [...tiles].sort((a, b) => b.lines - a.lines);
  lines.forEach((t, i) => i && t.lines < lines[i - 1].lines && assert.ok(t.s <= lines[i - 1].s, "a bigger tile never holds fewer lines"));
}

const drawing = (name) => {
  const { note, columns, ...object } = json(path.join(WORKED, `${name}.json`)).figure.regions[0].object;
  return object;
};

test("tiles fill every worked object exactly, over many counts and seeds", () => {
  for (const name of NAMES) for (const [count, seed] of [[24, 1], [37, 2], [81, 3], [150, 4], [260, 5]]) assertExact(made(count, drawing(name), { seed }));
});

test("one folder, or two, still gives touching tiles different colours", () => {
  for (const folders of [1, 2, 3]) assertExact(made(48, { layers: BOOK }, { folders }));
});

test("a handful of tiles fills a plain shape, and any other shape says which to draw", () => {
  const square = { layers: [{ as: "text", path: "M0 4H36V16H0Z" }, { as: "tiles", path: "M0 16H24V40H0Z" }] };
  for (const count of [1, 4, 6, 7, 8, 11, 13, 16]) assertExact(made(count, square));
  const strip = (n) => ({ layers: [{ as: "text", path: "M0 0H30V20H0Z" }, { as: "tiles", path: `M0 ${40 - 30 / n}H30V40H0Z` }] });
  for (const count of [2, 3, 5]) assertExact(made(count, strip(count)));
  const started = Date.now();
  const { spec, facts } = made(3, square);
  assert.throws(() => tilesOf(spec, facts), /exactly 3 tiles.*a rectangle 3 times as wide as it is tall/);
  const thin = made(400, { layers: [{ as: "text", path: "M0 0H36V30H0Z" }, { as: "tiles", path: "M0 38H36V40H0Z" }] });
  assert.throws(() => tilesOf(thin.spec, thin.facts), /400 tiles do not fit.*times larger/);
  assert.ok(Date.now() - started < 30_000, "a hopeless shape is given up in seconds");
});

test("the same spec gives the same poster, and another seed another arrangement", () => {
  const { spec, facts } = made(90, drawing("passlib"));
  const layout = (s) => JSON.stringify(tilesOf(s, facts).tiles);
  assert.equal(layout(structuredClone(spec)), layout(structuredClone(spec)));
  assert.notEqual(layout({ ...spec, seed: 9 }), layout(spec));
});

test("the worked specs are valid, exact and true to their captions", () => {
  const counts = { leaflet: 83, nodemailer: 33, passlib: 65, tone: 185, express: 114 };
  for (const name of NAMES) {
    const spec = json(path.join(WORKED, `${name}.json`));
    const data = json(path.join(WORKED, `${name}-tiles.json`));
    assert.deepEqual(validateSpec(spec), [], name);
    assert.equal(data.hash, factsHash(data), `${name}: the data is as compose wrote it`);
    assert.equal(data.units.length, counts[name]);
    assert.ok(spec.source.licence && spec.source.credit, `${name} credits its source`);
    assertExact({ spec, facts: { tiles: data } });
  }
});

test("bare compose starts a tiles poster, and --frame tiles is the same", (t) => {
  const p = project(t, plainFiles(30));
  const r = p.compose();
  assert.equal(r.status, 0, r.stderr);
  const bare = fs.readFileSync(p.spec, "utf8");
  const spec = JSON.parse(bare);
  assert.equal(spec.frame, "tiles");
  assert.equal(spec.figure.regions[0].unit, "file");
  assert.equal(json(p.data).units.length, 30);
  assert.equal(p.compose("--frame", "tiles", "--force").status, 0);
  assert.equal(fs.readFileSync(p.spec, "utf8"), bare);
  assert.equal(p.compose("--ground", "straw", "--force").status, 0);
  assert.equal(json(p.spec).ground, "straw");
  assert.equal(p.compose().status, 1, "a spec that may hold words is not overwritten");
});

test("the flags of the other styles still reach them", (t) => {
  const p = project(t, plainFiles(30));
  for (const [flags, frame, style] of [
    [["--style", "collage"], "luminous", "collage"],
    [["--frame", "luminous"], "luminous"],
    [["--accent", "area:src/part0"], "luminous", "collage"],
    [["--frame", "luminous", "--style", "contour"], "luminous", "contour"],
    [["--frame", "plate"], "plate"],
    [["--field", "wave"], "loose"],
    [["--style", "relief"], "loose"],
    [["--frame", "signal", "--field", "slabs"], "signal"],
    [["--from", "hourglass"], "swiss"],
  ]) {
    const r = vyo("compose", p.facts, ...flags, "--out", p.spec, "--force");
    assert.equal(r.status, 0, `${flags.join(" ")}: ${r.stderr}`);
    const spec = json(p.spec);
    assert.equal(spec.frame, frame, flags.join(" "));
    if (style) assert.equal(spec.style, style, flags.join(" "));
  }
  assert.ok(!fs.existsSync(p.data), "none of them reads the source");
  assert.equal(vyo("compose", p.facts, "--frame", "luminous", "--unit", "file", "--out", p.spec, "--force").status, 2);
});

test("an untouched scaffold fails and names what to write", (t) => {
  const p = project(t, plainFiles(30));
  p.compose();
  const r = vyo("sketch", p.spec, "--strict");
  assert.equal(r.status, 1);
  for (const what of [/✗ spec: headline: still the placeholder; write/, /✗ spec: figure\.regions\[0\]\.object\.layers\[0\]\.path: still the placeholder; draw/, /object\.note: still the placeholder/, /product\.name: still the placeholder/]) assert.match(r.stdout + r.stderr, what);
  assert.doesNotMatch(JSON.stringify(json(p.spec)), /"path":"M/, "the scaffold offers no ready drawing");
});

test("the headline is short and plain, and the caption tells the true unit", (t) => {
  const p = project(t, plainFiles(30));
  p.compose();
  const fresh = fill(p.spec);
  const wrong = (change) => {
    const spec = structuredClone(fresh);
    change(spec);
    return validateSpec(spec).join("\n");
  };
  assert.equal(wrong(() => {}), "");
  assert.match(wrong((s) => (s.headline = ["Keeps every order you ever made", "in one safe place."])), /headline: 10 words; at most 8/);
  assert.match(wrong((s) => (s.headline = ["A fast REST API", "for orders."])), /headline: jargon/);
  assert.match(wrong((s) => (s.figure.texts[0].text = "Thirty files, one tile each.")), /must start with "\{count\} "/);
  assert.match(wrong((s) => (s.figure.texts[0].text = "{count} functions, one tile each.")), /must say what one tile is/);
  assert.match(wrong((s) => (s.figure.regions[0].object.columns = 90)), /the smallest that reads/);
  assert.match(wrong((s) => (s.palette = ["pine", "#ff6a2b", "straw", "pink"])), /"#ff6a2b" is not a tiles colour/);
  const facts = { ...json(p.facts), tiles: json(p.data) };
  const wide = structuredClone(fresh);
  wide.headline = ["Keeps extraordinarily complicated international orders"];
  assert.ok(runChecks("spec", { spec: wide, facts, presets: {} }).some((f) => f.id === "tiles-type" && /between its margins/.test(f.message)));
});

test("a small, lopsided or cut-off drawing is flagged, and the worked ones are not", () => {
  const flagged = (object) => {
    const { spec, facts } = made(40, object);
    assert.deepEqual(validateSpec(spec), []);
    return runChecks("spec", { spec, facts, presets: {} }).filter((f) => f.id === "tiles-object").map((f) => f.message).join("\n");
  };
  const halves = (x, y, w, h) => ({ layers: [{ as: "text", path: `M${x} ${y}h${w / 2}v${h}h${-w / 2}Z` }, { as: "tiles", path: `M${x + w / 2} ${y}h${w / 2}v${h}h${-w / 2}Z` }] });
  assert.equal(flagged(halves(2, 4, 32, 36)), "");
  assert.match(flagged(halves(2, 0, 32, 40)), /touches the top of the sheet/);
  assert.match(flagged(halves(12, 28, 12, 12)), /12 by 12 units .*make it at least 24 wide or 28 tall/);
  assert.match(flagged(halves(6, 4, 36, 36)), /runs 6\.0 units past the field/);
  for (const name of NAMES) assert.equal(flagged(drawing(name)), "", name);
});

test("a scan of another folder, or of older source, is refused", (t) => {
  const p = project(t, plainFiles(30));
  const other = project(t, { "a.js": "const a = 1;\n" });
  const wrong = vyo("compose", p.facts, "--repo", other.repo, "--out", p.spec);
  assert.equal(wrong.status, 1);
  assert.match(wrong.stderr, /✗ .*is not the source this scan was made from: 31 files differ .*Point --repo at the scanned folder/);
  fs.appendFileSync(path.join(p.repo, "src/part0/file0.js"), "const late = 1;\n");
  assert.match(p.compose().stderr, /src\/part0\/file0\.js has \d+ lines, not \d+/);
  const none = vyo("compose", p.facts, "--out", p.spec);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /add --repo/);
});

test("data that no longer matches the scan or the spec fails", (t) => {
  const p = project(t, plainFiles(30));
  p.compose();
  const spec = fill(p.spec);
  const facts = json(p.facts);
  const data = json(p.data);
  const found = (d, s = spec) => runChecks("spec", { spec: s, facts: { ...facts, tiles: d }, presets: {} }).filter((f) => f.id === "tiles-data").map((f) => f.message).join("\n");
  assert.equal(found(data), "");
  assert.match(found({ ...data, units: data.units.slice(1) }), /29 tiles for the scan's 30 files/);
  assert.match(found({ ...data, units: [{ ...data.units[0], lines: 999 }, ...data.units.slice(1)] }), /does not match/);
  assert.match(found({ ...data, units: [data.units[1], ...data.units.slice(1)] }), /listed twice/);
  assert.match(found({ ...data, facts: "000000000000" }), /made from scan 000000000000/);
  // An edited file is refused before any of that, and so is a missing one.
  save(p.data, { ...data, units: data.units.slice(1) });
  assert.match(vyo("sketch", p.spec).stderr, /was changed after compose wrote it/);
  fs.rmSync(p.data);
  assert.match(vyo("sketch", p.spec).stderr, /cannot read .*--keep/);
});

test("--keep reads the source again and leaves the words and the drawing", (t) => {
  const p = project(t, plainFiles(30));
  p.compose();
  fill(p.spec, (s) => (s.figure.regions[0].passage.swell = 2));
  const r = p.compose("--keep", "--unit", "function", "--passage", "src/part1/file1.js", "--start", "return value + 1;");
  assert.equal(r.status, 0, r.stderr);
  const spec = json(p.spec);
  const region = spec.figure.regions[0];
  assert.deepEqual(spec.headline, ["Keeps every order", "in one place."]);
  assert.deepEqual(region.object.layers, BOOK);
  assert.deepEqual(region.passage, { file: "src/part1/file1.js", from: "return value + 1;", swell: 2 });
  assert.match(spec.figure.texts[0].text, /^\{count\} named functions/);
  assert.deepEqual(validateSpec(spec), []);
});

test("the unit follows the size of the project, and the caption states it", (t) => {
  const unitOf = (files, ...extra) => {
    const p = project(t, files);
    const r = p.compose(...extra);
    return { r, data: r.status === 0 ? json(p.data) : null, caption: r.status === 0 ? json(p.spec).figure.texts[0].text : "" };
  };
  const one = unitOf({ "main.go": "package main\n\nfunc main() {\n\tprintln(1)\n}\n" });
  assert.equal(one.data.unit, "line");
  assert.equal(one.data.units.length, 4);
  const few = unitOf(many(3, (i) => [`m${i}.js`, Array.from({ length: 10 }, (_, k) => `export function f${i}x${k}() {}\n`).join("")]));
  assert.equal(few.data.unit, "function");
  assert.equal(few.data.units.length, 30);
  const nested = unitOf(many(600, (i) => [`p${i % 40}/f${i}.ts`, `export const a${i} = 1;\n`]));
  assert.equal(nested.data.unit, "folder");
  assert.equal(nested.data.units.length, 40);
  assert.equal(nested.data.units.reduce((n, u) => n + u.lines, 0), 600);
  const flat = unitOf(many(900, (i) => [`f${i}.ts`, `export const a${i} = 1;\n`]));
  assert.equal(flat.data.unit, "group");
  assert.equal(flat.caption, "{count} groups of up to 5 files, one tile each. Bigger tile, more lines.");
  assert.equal(flat.data.units.length, 180);
  const typed = unitOf({ "a.ts": "function a() {}\n" }, "--unit", "function");
  assert.equal(typed.r.status, 1);
  assert.match(typed.r.stderr, /counted only in plain JavaScript and Python/);
  assert.match(unitOf({ "readme.txt": "hello\n" }).r.stderr, /found no source files/);
});

test("functions are counted by name, not by the word function", () => {
  const js = `// function no() {}
const text = "function no() {}", re = /function no\\(\\) {}/;
function one() { return \`function no() {}\${two()}\`; }
const two = () => 1;
const box = { three: function () {} };
exports.none = function () {};
class Box { four() {} static async five() {} get six() { return 1; } constructor() { if (a) { b(); } } }
[1].map(function () {});
const result = (function () { return 1; })();
`;
  assert.deepEqual(functionsOf("a.js", js).map((f) => f.name), ["one", "two", "three", "four", "five", "six", "constructor"]);
  const py = `"""def no(): pass"""\n# def no(): pass\ndef one():\n    def two(): pass\n\nclass A:\n    async def three(self):\n        return "def no():"\n`;
  assert.deepEqual(functionsOf("a.py", py).map((f) => f.name), ["one", "two", "three"]);
});

test("what the scan leaves out, and what looks like a secret, never reaches the data", (t) => {
  const key = ["AKIA", "IOSFODNN7EXAMPLE"].join("");
  const files = {
    ...plainFiles(30),
    // The largest file is where compose would look first.
    "src/config.js": `export function connect() {\n  const password = "correct-horse-battery";\n  return open("${key}", password);\n}\n`.repeat(20),
    ".env": "HIDDEN_ENV=1\n",
    "src/.private.js": "const hiddenDotfile = 1;\n",
    "test/a.test.js": "const hiddenTest = 1;\n",
    "node_modules/x/index.js": "const hiddenVendored = 1;\n",
  };
  const p = project(t, files);
  assert.equal(p.compose().status, 0);
  const text = () => fs.readFileSync(p.data, "utf8") + fs.readFileSync(p.spec, "utf8");
  assert.doesNotMatch(text(), /HIDDEN_ENV|hiddenDotfile|hiddenTest|hiddenVendored|correct-horse|AKIA/);
  assert.notEqual(json(p.data).passage.file, "src/config.js");
  const asked = p.compose("--force", "--passage", "src/config.js");
  assert.equal(asked.status, 1);
  assert.match(asked.stderr, /looks like a password or a key; pick another passage/);
  assert.doesNotMatch(asked.stderr, /correct-horse|AKIA/);
  for (const out of [".env", "../shop-facts.json", "test/a.test.js"]) assert.match(p.compose("--force", "--passage", out).stderr, /is not a file in the scan/);
});

test("secrets are told from ordinary code", () => {
  const hidden = [
    `token: "${"9f8e7d6c5b4a".repeat(2)}"`, ["gh", "p_", "a1B2".repeat(9)].join(""), "postgres://admin:hunter2@db.example.com/shop", ["-----BEGIN RSA ", "PRIVATE KEY-----"].join(""),
    "DB_PASSWORD=supersecretvalue", ["sk", "live", "a1b2c3d4e5f6g7h8"].join("_"), `const k = "${"d41d8cd98f00b204e9800998ecf8427e"}";`,
  ];
  for (const s of hidden) assert.ok(secretAt(`const before = 1; ${s}`) >= 0, s);
  const plain = ["function getPasswordStrengthIndicatorComponent(value) {}", "const token = readToken(input);", "import { createCipheriv } from 'crypto';", "this.maximumNumberOfRedirectsAllowed = 20;", "https://example.com/a/very/long/path/to/some/page.html"];
  for (const s of plain) assert.equal(secretAt(s), -1, s);
});

test("source text cannot become markup, and the page still draws every letter", (t) => {
  const nasty = `</script><script>alert(1)</script><svg onload=alert(2)> & "quoted" 'single' ]]> \u202e \u0007\u001b[31m é 中 \u{1f600} \ufffe`;
  assert.equal(esc(`<a b="c">&'\u0000\u202e\ud800`), "&lt;a b=&quot;c&quot;&gt;&amp;&#39;  \ufffd");
  const p = project(t, many(30, (i) => [`src/g${i % 4}/e${i}.js`, `export function run${i}() { return "${nasty.replaceAll('"', "'")}"; }\n`]));
  const made = p.compose("--passage", "src/g0/e0.js", "--start", "</script><script>");
  assert.equal(made.status, 0, made.stderr);
  fill(p.spec, (s) => {
    s.product.name = "<b>Shop&Co</b>";
    s.figure.regions[0].object.note = "A ledger </title><script>alert(3)</script>.";
  });
  const r = vyo("render", p.spec, "--no-pdf");
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^PASS$/m);
  for (const ext of ["html", "svg"]) {
    const page = fs.readFileSync(p.spec.replace(/json$/, ext), "utf8");
    // The page carries one script, its own, after the drawing.
    assert.equal(page.split("<script").length, ext === "html" ? 2 : 1, `${ext} holds no script from the source`);
    assert.doesNotMatch(page, /<b>|<svg onload|\u202e|[\u0000-\u0008\u000b\u000c\u000e-\u001f]/i, `${ext} holds no source as markup`);
    assert.match(page, /&lt;b&gt;Shop&amp;Co/);
  }
});

test("render writes a 2160x2700 poster, a 320px thumbnail and the same SVG each time, and refuses a GIF", (t) => {
  const p = project(t, plainFiles(40));
  p.compose();
  fill(p.spec);
  const sketch = vyo("sketch", p.spec, "--strict");
  assert.equal(sketch.status, 0, sketch.stdout + sketch.stderr);
  assert.ok(fs.existsSync(p.spec.replace(".json", "-sketch.png")));
  const size = (file) => [16, 20].map((at) => fs.readFileSync(file).readUInt32BE(at));
  const r = vyo("render", p.spec);
  assert.match(r.stdout, /^PASS$/m, r.stdout + r.stderr);
  assert.deepEqual(size(p.spec.replace(".json", ".png")), [2160, 2700]);
  assert.deepEqual(size(p.spec.replace(".json", "-thumb.png")), [320, 400]);
  assert.ok(fs.statSync(p.spec.replace(".json", ".pdf")).size > 0);
  const svg = p.spec.replace(".json", ".svg");
  const first = fs.readFileSync(svg, "utf8");
  // The repo is gone: nothing after compose may need it.
  fs.rmSync(p.repo, { recursive: true });
  assert.equal(vyo("render", p.spec, "--no-png", "--no-pdf").status, 0);
  assert.equal(fs.readFileSync(svg, "utf8"), first);
  const gif = vyo("render", p.spec, "--gif");
  assert.equal(gif.status, 1);
  assert.match(gif.stderr, /✗ a tiles poster is a still/);
});
