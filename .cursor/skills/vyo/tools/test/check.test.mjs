import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { CHECKS, runChecks } from "../lib/check.mjs";
import { partsFromFacts } from "../lib/parts.mjs";
import { scanRepo } from "../lib/scan/index.mjs";

const region = (id, words, extra = {}) => ({ kind: "fill", id, polygon: [[0, 0], [10, 0], [10, 10]], words, tone: "mid", ...extra });
const spec = {
  frame: "swiss",
  theme: "light",
  hot: "leftovers",
  figure: { regions: [region("top", ["leftovers", "recipes"]), region("bottom", ["lists", "dinners"])], texts: [{ role: "masthead", id: "masthead" }] },
  notes: [{}, {}, {}],
};
const facts = { facts: [], empty: true, repo: { name: "recipe" } };
const sheet = { left: 0, top: 0, right: 840, bottom: 1190 };
const rect = (left, top, right, bottom) => ({ left, top, right, bottom });
// Two regions of 20 rows each, narrowing then widening, filling most of the area above a footer at 884.
const rows = [
  ...Array.from({ length: 20 }, (_, i) => ({ word: i % 2 ? "recipes" : "leftovers", region: "top", hot: i % 2 === 0, scrollWidth: 80, clientWidth: 90, rect: rect(60 + i * 15, 176 + i * 16, 780 - i * 15, 192 + i * 16) })),
  ...Array.from({ length: 20 }, (_, i) => ({ word: i % 2 ? "lists" : "dinners", region: "bottom", hot: false, scrollWidth: 80, clientWidth: 90, rect: rect(360 - i * 15, 560 + i * 16, 480 + i * 15, 576 + i * 16) })),
];
const page = (over = {}) => ({
  sheet, errors: [], drawn: true, inter: true, footerTop: 884,
  faces: [["Commit Mono", "400"], ["Commit Mono", "700"], ["Newsreader", "400"]].map(([family, weight]) => ({ family, weight, status: "loaded" })),
  texts: [{ text: "LEFTOVERS", color: "rgb(255, 79, 18)", hot: true, where: "region top" }],
  boxes: [{ color: "rgb(234, 232, 226)", hot: false, where: "sheet" }],
  rows,
  dots: [],
  regions: [{ id: "top", kind: "fill", bbox: rect(60, 176, 780, 500), rows: 20 }, { id: "bottom", kind: "fill", bbox: rect(75, 560, 765, 880), rows: 20 }],
  blocks: [{ name: "note", text: "a", rect: rect(0, 900, 200, 950), lines: 2, owner: "notes" }, { name: "note", text: "b", rect: rect(220, 900, 400, 950) }, { name: "note", text: "c", rect: rect(420, 900, 600, 950) }],
  figureHot: ["leftovers"],
  ...over,
});
const findings = (p, s = spec) => runChecks("page", { spec: s, facts, page: p });
const failures = (p, s) => findings(p, s).filter((f) => f.level === "fail");

test("a clean page passes every page check", () => assert.deepEqual(failures(page()), []));

test("product-name asks for the name as the product's docs write it, and says to keep a folder name the docs use", () => {
  const run = (name) => CHECKS.find((c) => c.id === "product-name").run({ spec: { ...spec, product: { name } }, facts: { ...facts, repo: { name: "axios" } } });
  assert.deepEqual(run("axios"), ['product name equals the folder name "axios"; write the name customers see, capitalised as the product\'s own docs write it. If the docs write it exactly "axios", keep it: this warning only asks you to check']);
  assert.deepEqual(run("Axios"), []);
});

test("each page check catches its defect", () => {
  const cases = [
    ["palette", { boxes: [{ color: "rgb(1, 2, 3)", hot: false, where: "a square" }] }, /a square uses rgb\(1, 2, 3\), not a light token/],
    ["hot-tagged", { texts: [{ text: "x", color: "rgb(255, 79, 18)", hot: false, where: "aside" }] }, /aside is in the accent colour without data-hot/],
    ["words-drawn", { figureHot: [] }, /the hot word "leftovers" is not drawn in the accent colour/],
    ["words-drawn", { rows: rows.filter((r) => r.word !== "dinners") }, /^region bottom: "dinners" never drawn; shorten the list or enlarge the path$/],
    ["rows-fit", { rows: [{ ...rows[0], scrollWidth: 120, clientWidth: 90 }] }, /needs 120px but has 90px/],
    ["fonts", { faces: [] }, /Commit Mono 400 did not load/],
    ["blocks-inside", { blocks: [...page().blocks, { name: "headline", text: "h", rect: rect(0, 1180, 10, 1200), lines: 1 }] }, /^headline runs off the sheet \(its bottom edge at 1200px, the sheet's at 1190px\)$/],
    ["blocks-inside", { blocks: [...page().blocks, { name: "meta", text: "m", rect: rect(560, 1120, 860, 1137), lines: 1 }] }, /^meta runs off the sheet \(its right edge at 860px, the sheet's at 840px\)$/],
    ["blocks-apart", { blocks: [...page().blocks, { name: "aside", text: "x", rect: rect(10, 910, 50, 920), lines: 1 }] }, /note overlaps aside/],
    ["blocks-apart", { blocks: [...page().blocks, { name: "aside", text: "x", rect: rect(100, 180, 200, 200), lines: 1 }] }, /aside overlaps the row "leftovers"|the row "leftovers" overlaps aside/],
    ["notes", { blocks: page().blocks.slice(0, 2) }, /the footer shows 2 notes; the spec has 3/],
    ["copy", { rows: [...rows, { ...rows[0], word: "webhooks" }] }, /region top: jargon: "webhooks"/],
    ["drawn", { drawn: false }, /never set window\.drawn/],
    ["text-clear", { covered: [{ block: "legend", ink: 8000, covered: 22, x: 93, y: 1059 }] }, /^22 px of the legend's letters are painted over near 93,1059; something is drawn on top of the text, so move the block clear of it$/],
    ["path", { regions: [{ id: "bottom", kind: "fill", bbox: rect(75, 560, 765, 910), rows: 20 }] }, /^region bottom reaches 26px below the footer; move it up by 26$/],
    ["path", { regions: [{ id: "bottom", kind: "fill", bbox: rect(75, 560, 900, 800), rows: 20 }] }, /^region bottom runs off the sheet/],
    ["region-size", { regions: [{ id: "top", kind: "fill", bbox: rect(60, 176, 780, 200), rows: 2 }] }, /^region top has 2 rows; it needs at least 4/],
    ["region-size", { regions: [{ id: "words", kind: "dots", bbox: rect(130, 300, 710, 900), rows: 4 }] }, /^region words does not fit/],
    ["regions-apart", { rows: [...rows, { ...rows[25], region: "top", rect: rect(482, 640, 600, 656) }] }, /^regions bottom and top touch at y 640/],
    ["silhouette", { rows: rows.slice(0, 3) }, /covers \d+% of the sheet above the footer; it needs 15%/],
    ["silhouette", { rows: rows.slice(0, 20) }, /spans \d+% of the height above the footer; it needs 55%/],
    ["row-variety", { rows: rows.map((r, i) => (r.region === "bottom" ? { ...r, rect: rect(100, 560 + (i - 20) * 16, 740, 576 + (i - 20) * 16) } : r)) }, /^region bottom is a box; a silhouette changes width along its whole height \(spread\/mean 0\.00, needs 0\.25\)$/],
  ];
  for (const [id, over, re] of cases) {
    const found = failures(page(over));
    assert.ok(found.some((f) => f.id === id && re.test(f.message)), `${id}: expected ${re} in ${JSON.stringify(found)}`);
  }
});

test("stamp-clear fails a cover whose xerox stamp prints over a text block, and passes one beside it", () => {
  const run = (stamp) => CHECKS.find((c) => c.id === "stamp-clear").run({ page: { cover: { stamp }, blocks: [{ name: "record", text: "r", rect: rect(640, 62, 796, 106) }, { name: "headline", text: "h", rect: rect(44, 140, 300, 170) }] } });
  assert.deepEqual(run(rect(640, 39, 796, 110)), ["the archive stamp (640,39 to 796,110) prints over the record's letters; the cover places its stamp itself, so this is an engine fault: try another layout and report it"]);
  assert.deepEqual(run(rect(470, 30, 630, 100)), []);
  assert.deepEqual(run(null), []);
});

test("cards-hold fails a block that runs past its card, and passes one held by its card", () => {
  const run = (blocks) => CHECKS.find((c) => c.id === "cards-hold").run({ page: { sheet, cards: [{ name: "legend", rect: rect(44, 1080, 400, 1146) }], blocks } });
  assert.deepEqual(run([{ name: "legend", rect: rect(60, 1092, 380, 1134) }, { name: "headline", rect: rect(44, 140, 300, 170) }]), []);
  assert.deepEqual(run([{ name: "legend", rect: rect(60, 1092, 412, 1134) }]), ["the legend's letters run past the legend card (text 60,1092 to 412,1134, card 44,1080 to 400,1146); the layout sizes its cards itself, so this is an engine fault: try another layout and report it"]);
});

test("thin-region warns for a narrow region, and a hole does not make a wide region thin", () => {
  const narrow = rows.map((r, i) => (r.region === "bottom" ? { ...r, rect: rect(380 - (i % 5) * 10, r.rect.top, 460 + (i % 5) * 10, r.rect.bottom) } : r));
  const thin = findings(page({ rows: narrow })).filter((f) => f.id === "thin-region");
  assert.deepEqual(thin.map((f) => [f.level, f.message]), [["warn", "region bottom reads as a column; widen it or make it part of the main silhouette (120px across on average, under 160px)"]]);
  const split = rows.flatMap((r) => (r.region === "top" ? [{ ...r, rect: { ...r.rect, right: r.rect.left + 40 } }, { ...r, rect: { ...r.rect, left: r.rect.right - 40 } }] : [r]));
  assert.deepEqual(findings(page({ rows: split })).filter((f) => ["thin-region", "row-variety"].includes(f.id)), []);
});

test("row-variety, thin-region and one-region are skipped when the figure has no fill regions", () => {
  const dotsOnly = { ...spec, figure: { ...spec.figure, regions: [{ kind: "dots", id: "words", lines: ["PLAN", "EAT"], x: 130, y: 56, cell: 20, tones: ["ink", "hot"] }] } };
  const p = page({ rows: [], regions: [{ id: "words", kind: "dots", bbox: rect(130, 56, 710, 736), rows: 2 }], dots: [{ word: "PLAN", region: "words", hot: false, rect: rect(130, 56, 710, 196) }, { word: "EAT", region: "words", hot: true, rect: rect(130, 236, 710, 736) }] });
  assert.deepEqual(findings(p, dotsOnly).filter((f) => ["row-variety", "thin-region", "one-region"].includes(f.id)), []);
});

test("one-region warns for a single plain fill region and not when there is an accent", () => {
  const one = { ...spec, figure: { ...spec.figure, regions: [region("top", ["leftovers", "recipes"])] } };
  const plain = page({ rows: rows.slice(0, 20).map((r) => ({ ...r, hot: false })) });
  assert.ok(findings(plain, one).some((f) => f.id === "one-region" && f.level === "warn"));
  assert.ok(!findings(page({ rows: rows.slice(0, 20) }), one).some((f) => f.id === "one-region"));
});

test("preset-copy warns only when every region's geometry is a preset's", () => {
  const p = { figure: { regions: [region("a", ["x", "y"]), region("b", ["x", "y"], { polygon: [[1, 1], [9, 1], [9, 9]] })] } };
  const warn = (regions) => runChecks("spec", { spec: { ...validish, figure: { ...validish.figure, regions } }, facts: { ...facts, hash: validish.facts }, presets: { p } }).filter((f) => f.id === "preset-copy");
  const validish = JSON.parse(JSON.stringify({ version: 3, frame: "swiss", facts: "d73b88fe2d4e", product: { name: "Pantry", repo: "recipe", date: "2026-11-07" }, theme: "light", headline: "Dinner.", hot: "x", figure: { fits: "A shape.", regions: [], texts: [{ role: "masthead", id: "masthead", x: 50, y: 36, w: 490 }] }, notes: [{ title: "a", text: "b" }, { title: "c", text: "d" }], notBuilt: [] }));
  assert.equal(warn([region("mine", ["x", "y"])]).length, 1);
  assert.equal(warn([region("mine", ["x", "y"], { polygon: [[2, 2], [9, 2], [9, 9]] })]).length, 0);
});

test("luminous-copy fails a headline or legend that did not print whole, and is quiet without measured copy", () => {
  const luminousSpec = { frame: "luminous", headline: "Dinner,  planned.", figure: { regions: [], texts: [{ role: "legend", text: "Red marks the weekly plan." }] } };
  const run = (copy) => findings(page({ luminous: { style: "obsidian", copy } }), luminousSpec).filter((f) => f.id === "luminous-copy");
  const block = (name, text) => ({ name, text, rect: rect(56, 432, 400, 480) });
  assert.deepEqual(run([block("headline", "Dinner, planned."), block("legend", "Red marks the weekly plan.")]), []);
  assert.deepEqual(run([block("headline", "Dinner, planned."), block("legend", "Red marks the")]), [{ id: "luminous-copy", level: "fail", message: 'the legend is cut: it prints "Red marks the", not the spec\'s whole text; this is an engine fault, report it' }]);
  assert.deepEqual(run([block("legend", "Red marks the weekly plan.")]).map((f) => f.message), ['the headline is cut: it prints "", not the spec\'s whole text; this is an engine fault, report it']);
  assert.deepEqual(run(null), []);
});

test("every check has a unique id, a level, a stage and a description", () => {
  assert.equal(new Set(CHECKS.map((c) => c.id)).size, CHECKS.length);
  for (const c of CHECKS) assert.ok(["fail", "warn"].includes(c.level) && ["spec", "page"].includes(c.stage) && c.about, c.id);
  assert.deepEqual(
    CHECKS.map((c) => c.id).sort(),
    ["accent-part", "band", "blocks-apart", "blocks-inside", "cards-hold", "copy", "cover-accent", "cover-names", "cover-seam", "cover-share", "cover-shell", "drawn", "facts-empty", "facts-hash", "field-parts", "fits", "fonts", "headline-lines", "hot-tagged", "labels-whole", "legend", "luminous-accent", "luminous-copy", "luminous-jargon", "luminous-sanctuary", "luminous-source", "luminous-subject", "luminous-tonal", "masthead-font", "notes", "one-region", "palette", "part-name", "part-unplain", "path", "plate-parts", "preset-copy", "product-name", "record", "region-size", "regions-apart", "row-variety", "rows-fit", "shape-accent", "shape-cover", "shape-dominant", "shape-edge", "shape-limb", "shape-name", "shape-rings", "shape-room", "shape-share", "shape-simple", "shape-thin", "shape-tone", "shape-upright", "silhouette", "spec", "stamp-clear", "still", "text-clear", "thin-region", "tiles-data", "tiles-drawn", "tiles-exact", "tiles-fit", "tiles-object", "tiles-type", "words-drawn"],
  );
});

const recipe = scanRepo(path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "recipe"));
const recipeParts = partsFromFacts(recipe);
const field = (over = {}) => ({ kind: "field", id: "wave", field: "wave", accent: "area:lib/plan", ...over });
const fieldSpec = (over) => ({ ...spec, hot: undefined, figure: { ...spec.figure, regions: [field(over)] } });
// One box-shaped row per part, all the same width: a field that a fill region's rules would call a box.
const fieldRows = recipeParts.map((p, i) => ({ word: p.name, region: "wave", part: p.id, hot: p.id === "area:lib/plan", scrollWidth: 80, clientWidth: 90, rect: rect(100, 40 + i * 14, 500, 53 + i * 14) }));
const fieldPage = (over = {}) => page({ rows: fieldRows, regions: [{ id: "wave", kind: "field", bbox: rect(100, 40, 500, 300), rows: fieldRows.length }], figureHot: ["Plan"], ...over });
const fieldFindings = (p, s) => runChecks("page", { spec: s, facts: recipe, page: p });

test("field-parts passes a field that draws every part, and names each part it never draws", () => {
  assert.deepEqual(fieldFindings(fieldPage(), fieldSpec()).filter((f) => f.id === "field-parts"), []);
  const missing = fieldFindings(fieldPage({ rows: fieldRows.filter((r) => r.part !== "area:lib/ai") }), fieldSpec());
  assert.deepEqual(missing.filter((f) => f.id === "field-parts").map((f) => [f.level, f.message]), [["fail", 'region wave: part "AI features" (area:lib/ai) is never drawn; move the text blocks that cover it']]);
  const lost = fieldFindings(fieldPage(), fieldSpec({ accent: "area:nowhere" })).filter((f) => f.id === "field-parts");
  assert.deepEqual(lost.map((f) => f.message), ["region wave: accent area:nowhere names no part; vyo parts lists the part ids"]);
  const withEmpty = {
    ...recipe,
    facts: [...recipe.facts, { id: "area:stubs", kind: "area", name: "Stubs", meta: { leaf: true } }],
    files: { ...recipe.files, "stubs/a.py": { area: "area:stubs", loc: 0 }, "stubs/b.py": { area: "area:stubs", loc: 0 }, "stubs/c.py": { area: "area:stubs", loc: 0 } },
  };
  assert.deepEqual(runChecks("page", { spec: fieldSpec(), facts: withEmpty, page: fieldPage() }).filter((f) => f.id === "field-parts"), []);
});

test("a field is exempt from row-variety, region-size, thin-region and the rows-crowding rule, not from blocks-apart", () => {
  const crowded = fieldRows.map((r) => ({ ...r, rect: { ...r.rect, top: 40, bottom: 53 } }));
  const ids = fieldFindings(fieldPage({ rows: crowded }), fieldSpec()).map((f) => f.id);
  for (const id of ["row-variety", "region-size", "thin-region"]) assert.ok(!ids.includes(id), id);
  assert.ok(!fieldFindings(fieldPage({ rows: crowded }), fieldSpec()).some((f) => f.id === "blocks-apart"));
  const covered = fieldFindings(fieldPage({ blocks: [...page().blocks, { name: "aside", text: "x", rect: rect(120, 44, 200, 60), lines: 1 }] }), fieldSpec());
  assert.ok(covered.some((f) => f.id === "blocks-apart" && /aside/.test(f.message)));
});

test("a wave's rows may pass behind the figure's texts and take the wave's violets; a terrain's may not, nor may a text", () => {
  const masthead = { name: "masthead", role: "masthead", text: "Pantry.", rect: rect(120, 44, 400, 120), lines: 1 };
  const behind = (over) => fieldFindings(fieldPage({ blocks: [...page().blocks, masthead] }), fieldSpec(over)).filter((f) => f.id === "blocks-apart");
  assert.deepEqual(behind(), []);
  assert.ok(behind({ field: "terrain" }).some((f) => /masthead/.test(f.message)));
  const violet = "rgb(122, 100, 220)";
  const palette = (texts) => fieldFindings(fieldPage({ texts }), fieldSpec()).filter((f) => f.id === "palette").map((f) => f.message);
  assert.deepEqual(palette([{ text: "server", color: violet, hot: false, where: "region wave" }]), []);
  assert.deepEqual(palette([{ text: "x", color: violet, hot: false, where: "aside" }]), ["aside uses rgb(122, 100, 220), not a light token"]);
});

test("a field poster without a hot word passes words-drawn; with one, the word must be in the accent", () => {
  assert.ok(!fieldFindings(fieldPage({ figureHot: [] }), fieldSpec()).some((f) => f.id === "words-drawn"));
  const withHot = { ...fieldSpec(), hot: "plan" };
  assert.ok(!fieldFindings(fieldPage(), withHot).some((f) => f.id === "words-drawn"));
  assert.ok(fieldFindings(fieldPage({ figureHot: [] }), withHot).some((f) => f.id === "words-drawn"));
});

test("part-unplain fails a vendor name that was never renamed; part-name warns for stray names and two parts with one name; accent-part warns when no accent is set", () => {
  const hypher = { facts: [{ id: "area:.", kind: "area", name: "Hypher", meta: { leaf: false } }, { id: "area:convex", kind: "area", name: "Convex", meta: { leaf: true } }, { id: "area:web", kind: "area", name: "Web", meta: { leaf: true } }], files: { "convex/a.ts": { area: "area:convex", loc: 50 }, "web/a.ts": { area: "area:web", loc: 50 } } };
  const runAll = (region) =>
    CHECKS.filter((c) => ["part-name", "part-unplain", "accent-part"].includes(c.id)).flatMap((c) => c.run({ spec: { product: { name: "Hypher" }, figure: { regions: [region] } }, facts: hypher }).map((message) => ({ id: c.id, level: c.level, message })));
  const run = (region) => runAll(region).filter((f) => !/keeps its scanned name|product name/.test(f.message));
  assert.deepEqual(runAll(field({ accent: "area:web", names: { "area:convex": "server" } })).map((f) => f.message), ['part "Web" (area:web) keeps its scanned name; give every part a plain lowercase name in names']);
  assert.deepEqual(runAll(field({ accent: "area:web", names: { "area:convex": "server", "area:web": "Hypher web" } })).map((f) => f.message), ['part "Hypher web" (area:web) is or contains the product name; give it a plain name in names']);
  assert.deepEqual(run(field({ accent: "area:web" })).map((f) => [f.id, f.level, f.message]), [["part-unplain", "fail", 'part "Convex" (area:convex) looks like a vendor or code name; add a plain name in names']]);
  assert.deepEqual(run(field({ accent: "area:web", names: { "area:convex": "server", "area:gone": "old" } })).map((f) => f.message), ["names has area:gone, which is not a part of region wave; vyo parts lists the part ids"]);
  assert.deepEqual(run(field({ accent: undefined, names: { "area:convex": "server" } })).map((f) => [f.id, f.message]), [["accent-part", "no accent part in region wave; set accent to the id of the part the poster is about (vyo parts lists them)"]]);
  assert.deepEqual(run(field({ accent: "area:web", names: { "area:convex": "Web" } })).map((f) => [f.level, f.message]), [["warn", 'parts area:convex and area:web are all called "Web"; give each a plain name of its own in names']]);
});

const loose = (legend, region = {}) => ({
  version: 3, facts: recipe.hash, product: { name: "Pantry", repo: "recipe", commit: "04186f4", date: "2026-11-07" }, theme: "light", headline: "Dinner, decided.",
  figure: {
    regions: [field({ fits: "Pantry's week travels from recipes to dinners.", names: { "area:lib/plan": "the plan" }, ...region })],
    texts: [{ role: "label", id: "label", x: 600, y: 40, w: 200 }, { role: "headline", id: "headline", x: 400, y: 80, w: 400 }, { role: "legend", id: "legend", x: 40, y: 800, w: 240, text: legend }],
  },
});
const specFindings = (s, id) => runChecks("spec", { spec: s, facts: recipe, presets: {} }).filter((f) => f.id === id).map((f) => f.message);

test("legend: a loose field poster's legend names the accent part and the field's measure", () => {
  assert.deepEqual(specFindings(loose("Each row is a part, as many rows as it has code. The dark rows are the plan."), "spec"), []);
  assert.deepEqual(specFindings(loose("Each row is a part, as many rows as it has code. The dark rows are the plan."), "legend"), []);
  const msg = 'must say what the picture encodes; name the accent part ("the plan") and the measure ("code" or "lines")';
  assert.deepEqual(specFindings(loose("Each row is a part, as many rows as it has code."), "legend"), [msg], "no accent name");
  assert.deepEqual(specFindings(loose("Each row is a part. The dark rows are the plan."), "legend"), [msg], "no measure");
  const terrain = specFindings(loose("Each peak is a part, as tall as its code. The orange peak is the plan.", { field: "terrain", fits: "The parts that matter most stand tallest." }), "legend");
  assert.deepEqual(terrain, ['must say what the picture encodes; name the accent part ("the plan") and the measure ("code" or "lines", and "files" or "wide")'], "a terrain also says files or wide");
  assert.deepEqual(specFindings({ ...loose("x"), frame: "swiss" }, "legend"), [], "a swiss poster has no legend to check");
});

test("fits: a field's fits uses one of the field's keywords, as the start of a word", () => {
  assert.deepEqual(specFindings(loose("The plan, in code."), "fits"), []);
  assert.deepEqual(specFindings(loose("The plan, in code.", { fits: "It hands the week on." }), "fits"), [], '"hands" starts with "hand"');
  assert.deepEqual(specFindings(loose("The plan, in code.", { fits: "A band of colour across the page." }), "fits"), ['region wave: fits must say why a wave matches the product\'s story; use "travel" or "flow" or "hand" or "move"']);
  assert.deepEqual(specFindings(loose("The plan, in code.", { field: "terrain", fits: "Pantry's week travels." }), "fits").length, 1, "a terrain needs its own keywords");
});

test("record: a loose poster draws one record line with the commit and the date", () => {
  const s = loose("x");
  const want = "Pantry at 04186f4, 7 November 2026. Drawn by Vyo.";
  const run = (blocks, spec = s) => runChecks("page", { spec, facts: recipe, page: page({ blocks }) }).filter((f) => f.id === "record").map((f) => f.message);
  assert.deepEqual(run([{ name: "record", text: want, rect: rect(40, 1150, 340, 1160) }]), []);
  assert.deepEqual(run([]), ["the poster shows 0 record lines; it needs exactly one"]);
  assert.deepEqual(run([{ name: "record", text: "Pantry, 7 November 2026. Drawn by Vyo.", rect: rect(40, 1150, 340, 1160) }], { ...s, product: { ...s.product, commit: undefined } }), ["the record line has no commit; set product.commit to the short hash (vyo compose --repo fills it)"]);
  assert.ok(!runChecks("page", { spec: { ...s, frame: "swiss", notes: [] }, facts: recipe, page: page({ blocks: [] }) }).some((f) => f.id === "record"), "swiss has no record line");
});

test("facts-empty speaks only in the swiss frame, whose footer prints counts", () => {
  const empty = { ...recipe, empty: true };
  const warned = (s) => runChecks("spec", { spec: s, facts: empty, presets: {} }).some((f) => f.id === "facts-empty");
  assert.equal(warned(loose("x")), false, "a loose field poster has no counts line");
  const check = CHECKS.find((c) => c.id === "facts-empty");
  assert.deepEqual([check.frames, check.run({ facts: empty }).length], [["swiss"], 1], "the swiss footer still warns");
});

test("part-name matches the product name by whole word only, so short names like Go do not flag algorithms", () => {
  const tiny = {
    facts: [{ id: "area:algo", kind: "area", name: "Algorithms", meta: { leaf: true } }, { id: "area:rt", kind: "area", name: "Go runtime", meta: { leaf: true } }],
    files: { "algo/a.go": { area: "area:algo", loc: 50 }, "rt/b.go": { area: "area:rt", loc: 50 } },
  };
  const msgs = CHECKS.find((c) => c.id === "part-name").run({
    spec: { product: { name: "Go" }, figure: { regions: [field({ names: { "area:algo": "algorithms", "area:rt": "Go runtime" } })] } },
    facts: tiny,
  });
  assert.equal(msgs.some((m) => /algorithms/.test(m)), false);
  assert.equal(msgs.some((m) => /Go runtime/.test(m)), true);
});

test("shape checks run in the signal frame, palette prints ground on cover, and copy exempts product-name labels", () => {
  const shapeCover = CHECKS.find((c) => c.id === "shape-cover");
  assert.ok(shapeCover.frames.includes("signal"), "shape-cover includes signal frame");
  const shapeThin = CHECKS.find((c) => c.id === "shape-thin");
  assert.ok(shapeThin.frames.includes("signal"), "shape-thin includes signal frame");
  const paletteMsgs = CHECKS.find((c) => c.id === "palette").run({
    spec: { frame: "cover", ground: "navy", figure: { regions: [] } },
    page: page({ boxes: [{ color: "rgb(1, 2, 3)", hot: false, where: "sheet" }], texts: [] }),
  });
  assert.deepEqual(paletteMsgs, ["sheet uses rgb(1, 2, 3), not a navy token"]);
  const copyMsgs = CHECKS.find((c) => c.id === "copy").run({
    spec: { frame: "loose", product: { name: "MyTool.js" }, figure: { regions: [] } },
    page: page({
      rows: [],
      blocks: [
        { name: "label", role: "label", text: "MYTOOL.JS", owner: "figure", rect: rect(40, 40, 140, 60) },
        { name: "headline", role: "headline", text: "MyTool.js draws code.", owner: "figure", rect: rect(40, 80, 340, 140) },
      ],
    }),
  });
  assert.deepEqual(copyMsgs, []);
});
