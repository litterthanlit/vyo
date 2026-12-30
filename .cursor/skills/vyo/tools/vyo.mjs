#!/usr/bin/env node
// Vyo: repo -> facts.json -> poster spec -> poster (HTML, PNG, PDF), checked.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import { pathToFileURL, fileURLToPath } from "node:url";
import { stableStringify, factsHash } from "./lib/hash.mjs";
import { gitOutput } from "./lib/git.mjs";
import { scanRepoDetailed } from "./lib/scan/index.mjs";
import { showFacts, hiddenCodeHint } from "./lib/scan/show.mjs";
import { scaffoldSpec, coverScaffold, plateScaffold, luminousScaffold, validateSpec, THEMES, PLACEHOLDER } from "./lib/spec.mjs";
import { SHAPE_STYLES, DEFAULT_STYLE } from "./lib/fields/shape.mjs";
import { sketch, sketchImage } from "./lib/sketch.mjs";
import { coverSketchLines, coverSketchFindings, coverSketchImage } from "./lib/cover-sketch.mjs";
import { COVER_LIMITS, coverWindow } from "./lib/cover-report.mjs";
import { coverOf } from "./lib/cover-render.mjs";
import { plateSketchLines, plateSketchImage } from "./lib/plate-render.mjs";
import { luminousSketchText, resolveLuminousStyle } from "./lib/luminous-render.mjs";
import { COVER_GROUNDS, COVER_LOOKS, COVER_CROPS, COVER_LAYOUTS, COVER_FINISHES, coverLegend } from "./lib/cover.mjs";
import { PLATES, PLATE_NAMES } from "./lib/plates/index.mjs";
import { SILHOUETTES, SILHOUETTE_NAMES } from "./lib/silhouettes.mjs";
import { SHAPE_KEYS, GRID, ADVANCE, SHEET, FORMAT_NAMES } from "./lib/geometry.mjs";
import { SHAPE_KINDS, SHAPE_ROOM } from "./lib/mask.mjs";
import { buildPage, buildSvg, sheetFor, renderPage, renderLuminousSketch, renderLuminousBatch, withBrowser, GifFailure, PageFailure, PAPERS, floorFor, FLOOR_STEP, fieldSpace } from "./lib/render.mjs";
import { paletteError, palettesFor, startingMotion } from "./lib/luminous/palettes.mjs";
import { ROLES, FRAMES, RECORD_FRAMES, LUMINOUS_THEMES, LUMINOUS_STYLES, LUMINOUS_PALETTES, LUMINOUS_CORE_PALETTES, LUMINOUS_PALETTE_WORDS, LUMINOUS_MOTION, luminousEngine, motionText, scaffoldPlaces } from "./lib/frame.mjs";
import { cornersLine } from "./lib/geometry.mjs";
import { runChecks, CHECKS } from "./lib/check.mjs";
import { NoBrowser } from "./lib/browser.mjs";
import { MaskFailure, BUNDLED_MASKS } from "./lib/png-mask.mjs";
import { init, chooseEditors, EDITORS } from "./lib/init.mjs";
import { FIELDS } from "./lib/fields/index.mjs";
import { partsFromFacts, partOptions, regionParts, accentIds, unplainName, sameNames, dominance, aroundProduct, splitPieces, PART_DEFAULTS } from "./lib/parts.mjs";
import { tilesScaffold } from "./lib/tiles/rules.mjs";
import { RANGE as TILE_RANGE, tilesData, writeData } from "./lib/tiles/source.mjs";
import { tilesOf } from "./lib/tiles/tiles.mjs";
import { objectImage, objectStats, tilesImage } from "./lib/tiles/page.mjs";
import { GROUNDS as TILE_GROUNDS, PAGE as TILE_PAGE, UNITS, UNIT_NAMES, captionFor } from "./lib/tiles/theme.mjs";
import { TilesFailure } from "./lib/tiles/util.mjs";
import { pickField, pickSilhouette, readRecent, recordShape, usedAgo } from "./lib/recent.mjs";

const USAGE = `Usage:
  vyo init    [--cursor] [--claude] [--codex] [--dir <repo-dir>]
  vyo scan    <repo-dir> --out <dir>/<repo>-facts.json
  vyo show    <facts.json>
  vyo presets [<id>]
  vyo parts   <facts.json> [--style rings|relief|symbols] [--field ${Object.keys(FIELDS).join("|")}] [--split <part id>]...
  vyo shapes  [--log <file>]
  vyo compose <facts.json> --repo <repo-dir> [--unit ${UNIT_NAMES.join("|")}] [--ground ${Object.keys(TILE_GROUNDS).join("|")}] [--seed <n>] [--passage <file>] [--start "<first words>"] [--out <spec.json>] [--keep] [--force]
              a tiles poster, the default. Every other look needs its flags:
  vyo compose <facts.json> [--frame ${FRAMES.join("|")}] [--plate ${PLATE_NAMES.join("|")}] [--field ${Object.keys(FIELDS).join("|")}] [--style ${Object.keys(SHAPE_STYLES).join("|")}|${LUMINOUS_STYLES.join("|")}] [--palette ${LUMINOUS_PALETTES.join("|")}] [--look ${COVER_LOOKS.join("|")}] [--finish ${COVER_FINISHES.join("|")}] [--layout ${COVER_LAYOUTS.join("|")}] [--ground ${Object.keys(COVER_GROUNDS).join("|")}] [--format ${FORMAT_NAMES.join("|")}] [--crop ${COVER_CROPS.join("|")}] [--split <part id>]... [--seed <n>] [--accent <part id>] [--from <preset>] [--theme light|dark|obsidian|alabaster] [--repo <repo-dir>] [--out <spec.json>] [--shapes-log <file>] [--force]
  vyo sketch  <spec.json> [--strict] [--facts <facts.json>]
  vyo render  <spec.json> [--facts <facts.json>] [--out <dir>] [--no-png] [--no-pdf] [--gif] [--paper ${PAPERS.join("|")}]
  vyo series  <spec1.json> <spec2.json> [...] --out <base> [--gif]
  vyo check   <spec.json> [--facts <facts.json>]

Exit codes: 0 ok (warnings start with "! "), 1 a rule failed (lines start with "✗ "), 2 usage.`;

const err = (s) => process.stderr.write(s + "\n");
const warn = (s) => err("! " + s);
const fail = (s) => err("✗ " + s);

class Usage extends Error {}
class Failure extends Error {}

function args(argv, options, count) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options, allowPositionals: true });
  } catch (e) {
    throw new Usage(e.message);
  }
  if (parsed.positionals.length !== count) throw new Usage(`expected ${count} argument${count === 1 ? "" : "s"}, got ${parsed.positionals.length}`);
  return { pos: parsed.positionals, opt: parsed.values };
}

function readJson(file, what) {
  let text;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (e) {
    throw new Failure(`cannot read ${file}: ${e.code || e.message}`);
  }
  try {
    return JSON.parse(text);
  } catch (e) {
    throw new Failure(`${file} is not valid JSON (${what}): ${e.message}`);
  }
}

function readFacts(file) {
  const facts = readJson(file, "facts.json");
  if (!facts || facts.version !== 1 || !Array.isArray(facts.facts) || typeof facts.files !== "object") {
    throw new Failure(`${file} is not a facts.json (expected version 1 with facts and files); run vyo scan`);
  }
  if (facts.hash !== factsHash(facts)) throw new Failure(`${file}: hash does not match its content. Run vyo scan again before using this file.`);
  return facts;
}

const isInside = (child, parent) => {
  const rel = path.relative(parent, child);
  return rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel));
};
const realOrResolved = (p) => {
  try {
    return fs.realpathSync(p);
  } catch {
    return path.resolve(p);
  }
};

function cmdScan(argv) {
  const { pos, opt } = args(argv, { out: { type: "string" } }, 1);
  if (!opt.out) throw new Usage("scan needs --out <facts.json>");
  const dir = path.resolve(pos[0]);
  if (!fs.existsSync(dir)) throw new Failure(`${pos[0]} does not exist`);
  if (!fs.statSync(dir).isDirectory()) throw new Failure(`${pos[0]} is not a directory`);
  const out = opt.out;
  if (out !== "-") {
    const outAbs = path.resolve(out);
    const outReal = path.join(realOrResolved(path.dirname(outAbs)), path.basename(outAbs));
    const inVyo = path.dirname(outAbs) === path.join(dir, "vyo") || path.dirname(outReal) === path.join(realOrResolved(dir), "vyo");
    if (!inVyo && (isInside(outAbs, dir) || isInside(outReal, realOrResolved(dir)))) {
      throw new Failure(`--out ${out} is inside the scanned repo; the scanner never writes there, except ${pos[0]}/vyo/. Pick a path outside ${pos[0]}`);
    }
  }
  const { facts, diag } = scanRepoDetailed(dir);
  const text = stableStringify(facts, 1);
  if (out === "-") process.stdout.write(text);
  else {
    fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
    fs.writeFileSync(out, text);
  }
  const n = (k) => facts.facts.filter((f) => f.kind === k).length;
  const pl = (k, one, many) => `${n(k)} ${n(k) === 1 ? one : many}`;
  const loc = Object.values(facts.files).reduce((s, f) => s + (f.gen ? 0 : f.loc), 0);
  const summary =
    `Scanned ${facts.repo.name}: ${pl("screen", "screen", "screens")}, ${pl("endpoint", "endpoint", "endpoints")}, ${pl("table", "table", "tables")}, ` +
    `${pl("service", "service", "services")}, ${n("ai")} AI, ${pl("job", "job", "jobs")}, ${pl("area", "area", "areas")}, ` +
    `${Object.keys(facts.files).length} files, ${loc} lines${out === "-" ? "" : ` → ${out}`} (hash ${facts.hash})`;
  (out === "-" ? process.stderr : process.stdout).write(summary + "\n");
  if (facts.empty) warn(loc ? "No application features detected. You can still draw the project by code size." : "No code to draw. Use a fill preset with vyo compose --from <preset>.");
  const hidden = hiddenCodeHint(facts);
  if (hidden) warn(hidden);
  const x = facts.excluded;
  if (x.files) {
    const top = Object.entries(x.by).sort((a, b) => b[1].lines - a[1].lines || (a[0] < b[0] ? -1 : 1)).slice(0, 5);
    warn(`Left out ${x.files} source file${x.files === 1 ? "" : "s"} (${x.lines} lines) as tests, build output, vendored or hidden code: ${top.map(([k, v]) => `${k} ${v.files} files/${v.lines} lines`).join(", ")}${Object.keys(x.by).length > top.length ? ", …" : ""}`);
  }
  const s = diag.skipped;
  if (s.big || s.binary || s.unreadable || s.capped) warn(`Skipped files: ${s.big} over 512 KB, ${s.binary} binary, ${s.unreadable} unreadable, ${s.capped} past the 20000-file cap`);
  if (diag.parseFailures.length) warn(`Could not parse ${diag.parseFailures.length} config file(s): ${diag.parseFailures.slice(0, 3).join(", ")}`);
  if (diag.errors.length) warn(`${diag.errors.length} detector problem(s), results may be partial: ${diag.errors.slice(0, 3).join(" | ")}`);
  return 0;
}

const pct = (n) => `${n > 0 && n < 0.01 ? Math.round(n * 1000) / 10 : Math.round(n * 100)}%`;

function shapeOptions(opt) {
  if (opt.style !== undefined) {
    if (!Object.hasOwn(SHAPE_STYLES, opt.style)) throw new Usage(`--style ${opt.style} is not a style; use ${Object.keys(SHAPE_STYLES).join(", ")}`);
    opt.field ??= "shape";
    if (opt.field !== "shape") throw new Usage("--style picks a shape field's look; pass --field shape");
  }
  if (opt.split && opt.field !== "shape") throw new Usage("--split cuts a part of a shape field; pass --field shape");
  if (opt.split?.length > 4) throw new Usage("Use at most four --split options");
}

function cmdParts(argv) {
  const { pos, opt } = args(argv, { field: { type: "string" }, style: { type: "string" }, split: { type: "string", multiple: true } }, 1);
  if (opt.field !== undefined && !FIELDS[opt.field]) throw new Usage(`--field ${opt.field} is not a field; use ${Object.keys(FIELDS).join(" or ")}`);
  shapeOptions(opt);
  const facts = readFacts(pos[0]);
  const options = partOptions(opt);
  const parts = partsFromFacts(facts, options);
  const lines = parts.reduce((s, p) => s + p.loc, 0);
  const files = parts.reduce((s, p) => s + p.files, 0);
  const width = Math.max(2, ...parts.map((p) => p.id.length));
  const twin = new Map(sameNames(parts).flatMap((g) => g.map((p) => [p.id, g.filter((q) => q !== p).map((q) => q.id).join(", ")])));
  const flag = (p) => (unplainName(p.name) ? "  ! looks like a vendor or code name" : twin.has(p.id) ? `  ! same name as ${twin.get(p.id)}` : "");
  const out = [
    `${facts.repo.name}: ${parts.length} parts${opt.field ? ` of a ${opt.field}` : ""}, ${lines} lines in ${files} files (parts under ${pct(options.minShare ?? PART_DEFAULTS.minShare)} of the lines merge into their parent; at most ${options.maxParts ?? PART_DEFAULTS.maxParts})`,
    `${"id".padEnd(width)}  share  lines  files  name`,
    ...parts.map((p) =>
      `${p.id.padEnd(width)}  ${pct(lines ? p.loc / lines : 0).padStart(5)}  ${String(p.loc).padStart(5)}  ${String(p.files).padStart(5)}  ${p.name}${flag(p)}`,
    ),
    "Set a field's accent to one id. Give each flagged part a plain name in the field's names, keyed by its id.",
    ...dominantLines(facts, options, pos[0], opt.field),
  ];
  process.stdout.write(out.join("\n") + "\n");
  return 0;
}

/** The `!` lines `vyo parts` adds when one part is most of the code or there are too few parts. */
function dominantLines(facts, options, file, field) {
  const d = dominance(facts, options);
  if (!d) return [];
  const what = `! "${d.part.name}" (${d.part.id}) holds ${pct(d.share)} of the lines among ${d.count} parts; as a shape's accent it draws one slab of orange`;
  if (!d.split) return [`${what}, and it has no folders inside it to split: put the accent on a smaller part.`];
  const flags = [...(options.split ?? []), d.split.id].map((id) => `--split ${id}`).join(" ");
  return [`${what}. Split it into the ${d.split.into} inside it: vyo parts ${file} --field shape${options.style ? ` --style ${options.style}` : ""} ${flags} gives ${d.split.count} parts, the largest ${pct(d.split.largest)}${field === "shape" ? "" : " (a shape field only)"}; then write "split": [${[...(options.split ?? []), d.split.id].map((id) => `"${id}"`).join(", ")}] in the region and put the accent on one of them.`];
}

function cmdShow(argv) {
  const { pos } = args(argv, {}, 1);
  process.stdout.write(showFacts(readFacts(pos[0])));
  return 0;
}

const PRESET_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "presets");
/** @returns {Record<string, import("./lib/spec.mjs").Spec>} */
function loadPresets() {
  return Object.fromEntries(
    fs.readdirSync(PRESET_DIR).filter((f) => f.endsWith(".json")).sort().map((f) => [f.slice(0, -5), JSON.parse(fs.readFileSync(path.join(PRESET_DIR, f), "utf8"))]),
  );
}

const shapeOf = (r) => (r.kind === "field" ? `${r.field} field${r.accent ? `, accent ${r.accent}` : ""}` : r.kind === "dots" ? `dots, ${r.lines.length} lines` : `${SHAPE_KEYS.find((k) => r[k] !== undefined)}${r.holes ? ` with ${r.holes.length} hole${r.holes.length === 1 ? "" : "s"}` : ""}${r.hot ? ", hot" : ""}`);

function cmdPresets(argv) {
  const { pos } = args(argv, {}, argv.filter((a) => !a.startsWith("-")).length ? 1 : 0);
  const presets = loadPresets();
  if (pos.length) {
    const p = presets[pos[0]];
    if (!p) throw new Usage(`${pos[0]} is not a preset; one of ${Object.keys(presets).join(", ")}`);
    process.stdout.write(JSON.stringify(p.figure, null, 2) + "\n");
    return 0;
  }
  const out = [];
  for (const [id, p] of Object.entries(presets)) {
    out.push(
      id,
      `  fits: ${p.figure.fits ?? p.figure.regions.find((r) => r.kind === "field").fits}`,
      `  frame: ${p.frame ?? "loose"}, theme: ${p.theme}${p.accent ? ` with accent ${p.accent}` : ""}${p.notes ? `, ${p.notes.length} notes` : ""}`,
      `  regions: ${p.figure.regions.map((r) => `${r.id} (${shapeOf(r)})`).join(", ")}`,
      `  texts: ${p.figure.texts.map((t) => `${t.id} (${t.role}${t.hot ? ", hot" : ""})`).join(", ")}`,
      "",
    );
  }
  out.push("vyo presets <id> prints its figure; vyo compose <facts.json> --from <id> starts a spec from it.");
  process.stdout.write(out.join("\n") + "\n");
  return 0;
}

/** The numbers an agent places texts and regions by, printed by compose. */
function authoringNotes(notes, field) {
  const floor = floorFor(notes, 1);
  const aside = 12;
  return [
    `floor: ${floor}`,
    `  the footer's top for ${notes} notes and a one-line not-built list; each extra not-built line raises it ${FLOOR_STEP}px. Keep every region and text above it.`,
    `  The usual figure band is y 170 to ${floor}.`,
    `masthead: ${ROLES.swiss.masthead.lh(84)}px per line at size 84; it shrinks to fit w.`,
    `headline: ${ROLES.swiss.headline.lh(22)}px per line at size 22; a 224px column wraps it to 2 or 3 lines.`,
    `aside: ${ROLES.swiss.aside.lh(aside)}px per line, ${Math.round(ADVANCE * aside * 10) / 10}px per character at size ${aside}.`,
    ...(field
      ? [`field: ${field}, ${FIELDS[field].about}. Its rows come from the scan and skip the text blocks; move a text block and the field makes room.`]
      : [
          `rows: ${GRID[12].pitch}px apart at size 12, ${GRID[11].pitch}px at size 11, on a grid from the top of the sheet.`,
          "Pick a silhouette a person would name at thumbnail size and that acts out the main moment; hearts, circles and plain boxes are the defaults to avoid.",
        ]),
  ];
}

/** The numbers an agent places a loose or signal frame's texts by, printed by compose. */
function looseNotes(field, space, frame) {
  const L = ROLES[frame];
  const at = (r) => `${L[r].size[0]}px (${L[r].size[1]} to ${L[r].size[2]}), ${L[r].lh(L[r].size[0])}px per line`;
  return [
    `field: ${field}, ${FIELDS[field].about}. ${field === "shape" ? "No text sits on it." : "It runs to every edge it reaches; no text sits on it."}`,
    ...(field === "shape"
      ? ["texts: no coordinates. The engine places the label, headline, legend and paragraph in the room the shape leaves, in reading order, the headline sized to fit; vyo sketch prints where. Give a block x and y only to pin it there."]
      : [cornersLine(space.corners), "  Compose put the headline in the largest corner, the label in the smallest, the list in the tallest and the legend nearest the accent part. Move them within the corners; vyo sketch prints the corners again."]),
    `label ${at("label")}: the product name in capitals.`,
    `headline ${at("headline")}: the only large type, ragged on the side that faces the field (align right in a right corner).`,
    `paragraph ${at("paragraph")}: 0 to 2 of them, at most 2 sentences and ${L.paragraph.max} characters each.`,
    `legend ${at("legend")}: exactly one, at most 2 sentences and ${L.legend.max} characters, naming the accent part and the measure.`,
    `list ${at("list")}: parts: true prints the parts' plain names, one per line. rule ${at("rule")}: one character repeated across w.`,
    "record: render writes it at the bottom edge, or up the left edge when the field covers the bottom; set record to bottom or left to choose.",
    ...(field === "shape" ? shapeNotes() : []),
  ];
}

/** The shape format in a few lines, printed by compose --field shape. */
function shapeNotes() {
  const kinds = Object.entries(SHAPE_KINDS).map(([k, keys]) => `${k} {${Object.keys(keys).join(", ")}}`).join(", ");
  const R = SHAPE_ROOM;
  return [
    'shape: replace the placeholder with your silhouette, ops painted in order into one mask: { "ops": [...], "rotate": deg, "fit": { "w", "h", "cx", "cy" } }',
    `  or trace it from a PNG instead of ops: { "mask": "${BUNDLED_MASKS.join('" or "')}" or a path, "fit": ... }; its dark pixels are the silhouette.`,
    `  each op is { "add": kind, ... } or { "cut": kind, ... }, the first an add. Kinds: ${kinds}.`,
    '  example: { "add": "rect", "at": [16, 0], "size": [68, 16], "round": 3 }. ellipse r is [rx, ry]; arc from and to are degrees clockwise from twelve o\'clock; any op takes rotate about its own centre.',
    "  Coordinates are free units, y down: the engine measures what you painted and fits it.",
    `  Leave fit out: the shape is then as large as fits ${R.left}px in from the sides, ${R.top}px below the top (room for the words) and ${R.bottom}px above the bottom, and never bleeds; the engine then centres it in the room the words leave.`,
    "  fit.w or fit.h sets its share of the sheet's width or height instead (over 1 bleeds off, and the sketch says which edges), fit.cx and fit.cy its centre.",
    '  style: "relief" (the default) draws any outline as a lit volume in fine type; "rings" sets the names round the outline, ring inside ring, for a fat, round object, with "echo": 0 to 12 faded outlines; "symbols" draws it in shaded clusters of - : = + #, like ASCII art.',
    '  Relief reads optional hints: "face": "lit" or "dim" on an add, { "crease": kind, ... } ops (a fold, never the outline), region "bevel" 0 to 1 and "strata" { "by": "angle", "angle" } or { "by": "depth" }.',
  ];
}

function git(dir, format) {
  try {
    return gitOutput(dir, ["log", "-1", `--format=${format}`]).trim() || undefined;
  } catch {
    return undefined;
  }
}

function glyphLetter(name) {
  const found = String(name ?? "").match(/[A-Za-z0-9]/);
  return found ? found[0].toUpperCase() : "A";
}

// One valid op of each kind, printed by vyo shapes; a test validates them.
export const OP_EXAMPLES = {
  circle: { add: "circle", at: [50, 50], r: 30 },
  ellipse: { add: "ellipse", at: [50, 50], r: [30, 20] },
  rect: { add: "rect", at: [20, 30], size: [60, 40], round: 6 },
  capsule: { add: "capsule", from: [20, 50], to: [80, 50], r: 8 },
  arc: { add: "arc", at: [50, 50], r: 30, from: 270, to: 90, width: 8 },
  polygon: { add: "polygon", points: [[50, 10], [90, 90], [10, 90]], round: 3 },
  path: { add: "path", d: "M10 90 L50 10 L90 90 Z" },
};

function cmdShapes(argv) {
  const { opt } = args(argv, { log: { type: "string" }, "shapes-log": { type: "string" } }, 0);
  const file = opt.log ?? opt["shapes-log"] ?? path.join(process.cwd(), "vyo", "recent-shapes.json");
  const { shapes } = readRecent(file);
  const lines = Object.entries(FIELDS).map(([name, field]) => {
    const ago = usedAgo(shapes, name);
    return `${name} — ${field.about} — ${ago === null ? "never" : `last used ${ago} ago`}`;
  });
  const width = Math.max(...SILHOUETTE_NAMES.map((n) => n.length));
  lines.push(
    "",
    'Ready silhouettes for a shape, as "shape": { "like": "<name>" }. Pick the object that fits the product; draw your own only when none does:',
    ...SILHOUETTE_NAMES.map((n) => {
      const ago = usedAgo(shapes, n);
      const used = ago === null ? "" : ago === 0 ? " Picked for the latest cover here." : ` Picked here ${ago + 1} covers ago.`;
      return `  ${n.padEnd(width)}  for ${SILHOUETTES[n].suits}; drawn as ${SILHOUETTES[n].about.replace(/^[^:]*: /, "")}.${used}`;
    }),
    "",
    'To draw your own, "shape": { "ops": [...] } in a 100-unit box, y down, the first op an add. One op of each kind:',
    ...Object.entries(OP_EXAMPLES).map(([kind, op]) => `  ${kind.padEnd(8)}  ${JSON.stringify(op)}`),
  );
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/**
 * compose --frame cover: a scaffold whose only blanks are the words, the names, the accent and the shape, and the
 * parts printed with the ones that make a good outline accent marked.
 */
function composeCover(factsFile, opt) {
  for (const k of ["from", "style", "palette", "theme", "seed", "plate"]) if (opt[k] !== undefined) throw new Usage(`--${k} has no place on a cover; ${k === "theme" ? `set ground in the spec (${Object.keys(COVER_GROUNDS).join(", ")})` : `leave out --${k}`}`);
  if (opt.field !== undefined && opt.field !== "shape") throw new Usage("a cover draws a shape; leave out --field");
  if (opt.repo && (!fs.existsSync(opt.repo) || !fs.statSync(opt.repo).isDirectory())) throw new Failure(`--repo ${opt.repo} is not a directory`);

  const look = opt.look ?? "living";
  if (!COVER_LOOKS.includes(look)) throw new Usage(`--look ${look} is not a cover look; use ${COVER_LOOKS.join(", ")}`);
  const ground = opt.ground ?? (look === "xerox" ? "paper" : look === "spin" ? "acid" : "navy");
  if (!COVER_GROUNDS[ground]) throw new Usage(`--ground ${ground} is not a ground; use ${Object.keys(COVER_GROUNDS).join(", ")}`);
  const format = opt.format ?? "poster";
  if (!FORMAT_NAMES.includes(format)) throw new Usage(`--format ${format} is not a format; use ${FORMAT_NAMES.join(", ")}`);
  const crop = opt.crop ?? "center";
  if (!COVER_CROPS.includes(crop)) throw new Usage(`--crop ${crop} is not a crop; use ${COVER_CROPS.join(", ")}`);
  const layout = opt.layout ?? "classic";
  if (!COVER_LAYOUTS.includes(layout)) throw new Usage(`--layout ${layout} is not a layout; use ${COVER_LAYOUTS.join(", ")}`);
  const finish = opt.finish ?? "type";
  if (!COVER_FINISHES.includes(finish)) throw new Usage(`--finish ${finish} is not a cover finish; use ${COVER_FINISHES.join(", ")}`);
  const facts = readFacts(factsFile);
  const commit = opt.repo ? git(opt.repo, "%h") : undefined;
  const date = (opt.repo && git(opt.repo, "%cs")) ?? new Date().toISOString().slice(0, 10);
  if (!opt.repo) warn("no --repo, so no commit: the cover's record needs one; compose again with --repo <repo>");
  else if (!commit) warn(`${opt.repo} has no git history; the cover's record needs a commit, so use the swiss frame instead`);
  const L = COVER_LIMITS;
  const split = [...(opt.split ?? [])];
  const cut = [];
  const partsOf = (s) => partsFromFacts(facts, partOptions({ field: "shape", ...(s.length ? { split: s } : {}) }));
  let parts = partsOf(split);
  if (!parts.some((p) => p.loc > 0)) throw new Failure(`no parts to draw; the scan found no code, so a cover has nothing to show. Compose a fill poster instead: vyo compose ${factsFile} --from <preset>`);
  const linesIn = (list) => list.reduce((s, p) => s + p.loc, 0) || 1;
  const tried = new Set(split);
  for (let big; split.length < 4 && (big = parts.find((p) => p.loc / linesIn(parts) > L.share && !tried.has(p.id))); ) {
    tried.add(big.id);
    const finer = partsOf([...split, big.id]);
    const pieces = splitPieces(parts, finer, big.id);
    if (pieces.length < 2) continue;
    cut.push(`${big.id} (${pct(big.loc / linesIn(parts))}) into ${pieces.length} parts`);
    split.push(big.id);
    parts = finer;
  }
  if (!parts.some((p) => !aroundProduct(p.id) && p.loc > 0 && p.loc / linesIn(parts) <= L.share)) {
    throw new Failure(`no product part fits the cover's 40% accent limit. Try a fill poster: vyo compose ${factsFile} --from hourglass`);
  }
  if (opt.accent !== undefined && !accentIds(parts, opt.accent).size) throw new Usage(`--accent ${opt.accent} names no part; vyo parts ${factsFile} --field shape${split.map((s) => ` --split ${s}`).join("")} lists the part ids`);
  const out = opt.out ?? path.join(path.dirname(factsFile), `${facts.repo.name}-poster.json`);
  if (fs.existsSync(out) && !opt.force) throw new Failure(`${out} exists; it may hold your words. Pass --force to replace it with a fresh scaffold`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const earlier = (() => {
    try {
      return JSON.parse(fs.readFileSync(out, "utf8")).figure.regions[0].shape.like;
    } catch {
      return undefined;
    }
  })();
  const logFile = opt["shapes-log"] ?? path.join(path.dirname(path.resolve(out)), "recent-shapes.json");
  const readme = opt.repo ? fs.readdirSync(opt.repo).find((f) => /^readme/i.test(f) && fs.statSync(path.join(opt.repo, f)).isFile()) : undefined;
  const text = readme ? fs.readFileSync(path.join(opt.repo, readme), "utf8").slice(0, 6000) : "";
  const hashKey = parseInt(String(facts.hash).slice(0, 8), 16) || 0;
  const pick = SILHOUETTES[earlier] ? { name: earlier, matched: null } : pickSilhouette(SILHOUETTES, text, readRecent(logFile).shapes, hashKey);
  const like = pick.name;
  if (pick.matched) recordShape(logFile, like);
  const share = (p) => p.loc / linesIn(parts);
  const around = (p) => aroundProduct(p.id);
  const probe = coverScaffold(facts, { commit, date, split: split.length ? split : undefined, parts, strata: "outline", like, ground, look, format, crop, layout, finish, accent: parts[parts.length - 1].id });
  Object.assign(probe, { product: { ...probe.product, name: facts.repo.name }, headline: "One plain sentence about what the product does for a person." });
  probe.figure.texts[0].text = coverLegend(probe.figure.regions[0], facts.repo.name, "a plain name", ground);
  const win = coverWindow(coverOf(probe, facts));
  const fits = (p, [lo, hi]) => share(p) >= lo && share(p) <= hi;
  const outline = look === "living" && !!win.ring && parts.some((p) => !around(p) && fits(p, win.ring));
  const window = outline ? win.ring : win.band;
  const scaffold = coverScaffold(facts, { commit, date, accent: opt.accent, split: split.length ? split : undefined, parts, strata: outline ? "outline" : "down", like, ground, look, format, crop, layout, finish });
  fs.writeFileSync(out, JSON.stringify(scaffold, null, 2) + "\n");
  const S = SILHOUETTES[like];
  const width = Math.max(...parts.map((p) => p.id.length));
  const color = COVER_GROUNDS[ground].colorName ?? "orange";
  const accentLabel = outline ? `${color} outer ring on the ${S.noun}` : `${color} band across the ${S.noun}`;
  const lines = [
    `Wrote ${out}. Edit that file: replace each value that starts with "…" and change nothing else.`,
    ...(cut.length ? [`Split ${cut.join(", and ")}.`] : []),
    `parts (id, share of the code, scanned name). * marks a part that makes a good ${accentLabel}: ${pct(window[0])} to ${pct(window[1])} of the code. - marks code around the product, never the accent.`,
    ...parts.map((p) => `  ${around(p) ? "-" : fits(p, window) ? "*" : " "} ${p.id.padEnd(width)} ${pct(share(p)).padStart(4)}  ${p.name}${around(p) ? `  ${around(p)}, never the accent` : ""}${unplainName(p.name) ? "  ! needs a plain name" : ""}`),
    `accent: the id of the part the product is about. If it has no *, write it anyway: the sketch says how to make it show.`,
    `shape: compose picked the ${S.noun} ("like": "${like}"), for ${S.suits}${pick.matched?.length ? `; the README says ${pick.matched.map((w) => `"${w}…"`).join(", ")}` : ""}. If another object in vyo shapes suits the product better, write its name and put its name in the legend for "${S.noun}".`,
    `legend: the pattern is written; replace <product> and <the accent's plain name>, and delete the leading "…".`,
    `ground: ${Object.keys(COVER_GROUNDS).join(", ")}. look: ${COVER_LOOKS.join(", ")}. finish: ${COVER_FINISHES.join(", ")}. layout: ${COVER_LAYOUTS.join(", ")}. format: ${FORMAT_NAMES.join(", ")}. Names: every part, lowercase, at most 24 characters, saying what it does for a person.`,
    `Then: vyo sketch ${out}, open the sketch PNG, act on every finding, then vyo render ${out} --gif.`,
  ];
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/**
 * compose --frame plate: a pure vector data-art plate (`topo` or `blueprint`) in a curated gallery
 * ground and layout, auto-splitting any dominant part over 40% so the composition has rich architectural grain.
 */
function composePlate(factsFile, opt, seed) {
  for (const k of ["from", "style", "palette", "theme", "field", "look", "crop", "finish"]) {
    if (opt[k] !== undefined) throw new Usage(`--${k} has no place on a plate; leave out --${k}`);
  }
  const plate = opt.plate ?? "topo";
  if (!PLATE_NAMES.includes(plate)) throw new Usage(`--plate ${plate} is not a plate; use ${PLATE_NAMES.join(", ")}`);
  const ground = opt.ground ?? "obsidian";
  if (!COVER_GROUNDS[ground]) throw new Usage(`--ground ${ground} is not a ground; use ${Object.keys(COVER_GROUNDS).join(", ")}`);
  const layout = opt.layout ?? "editorial";
  if (!COVER_LAYOUTS.includes(layout)) throw new Usage(`--layout ${layout} is not a layout; use ${COVER_LAYOUTS.join(", ")}`);
  const format = opt.format ?? "poster";
  if (!FORMAT_NAMES.includes(format)) throw new Usage(`--format ${format} is not a format; use ${FORMAT_NAMES.join(", ")}`);

  const facts = readFacts(factsFile);
  const commit = opt.repo ? git(opt.repo, "%h") : undefined;
  const date = (opt.repo && git(opt.repo, "%cs")) ?? new Date().toISOString().slice(0, 10);
  if (!opt.repo) warn("no --repo, so no commit: the plate's record needs one; compose again with --repo <repo>");
  else if (!commit) warn(`${opt.repo} has no git history; the plate's record needs a commit, so use the swiss frame instead`);

  const split = [...(opt.split ?? [])];
  const cut = [];
  const partsOf = (s) => partsFromFacts(facts, partOptions({ ...(s.length ? { split: s } : {}) }));
  let parts = partsOf(split);
  if (!parts.length) throw new Failure(`no parts to draw; the scan found no code, so a plate has nothing to show. Compose a fill poster instead: vyo compose ${factsFile} --from <preset>`);
  const linesIn = (list) => list.reduce((s, p) => s + p.loc, 0) || 1;
  for (let big; split.length < 4 && (big = parts.find((p) => p.loc / linesIn(parts) > 0.4 && !split.includes(p.id))); ) {
    const finer = partsOf([...split, big.id]);
    if (finer.length <= parts.length) break;
    cut.push(`${big.id} (${pct(big.loc / linesIn(parts))}) into ${finer.length - parts.length + 1} parts`);
    split.push(big.id);
    parts = finer;
  }
  if (opt.accent !== undefined && !accentIds(parts, opt.accent).size) {
    throw new Usage(`--accent ${opt.accent} names no part; vyo parts ${factsFile} lists the part ids`);
  }
  const out = opt.out ?? path.join(path.dirname(factsFile), `${facts.repo.name}-poster.json`);
  if (fs.existsSync(out) && !opt.force) throw new Failure(`${out} exists; it may hold your words. Pass --force to replace it with a fresh scaffold`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

  const scaffold = plateScaffold(facts, {
    plate,
    commit,
    date,
    accent: opt.accent,
    split: split.length ? split : undefined,
    parts,
    ground,
    layout,
    format,
    seed,
  });
  fs.writeFileSync(out, JSON.stringify(scaffold, null, 2) + "\n");

  const share = (p) => p.loc / linesIn(parts);
  const around = (p) => aroundProduct(p.id);
  const width = Math.max(...parts.map((p) => p.id.length));
  const lines = [
    `Wrote ${out} (${plate} plate on ${ground} ground, ${layout} layout). Edit that file: replace each value that starts with "…" and change nothing else.`,
    ...(cut.length ? [`Split ${cut.join(", and ")}, so no single part dominates the plate.`] : []),
    `parts (id, share of the code, scanned name). * marks a good accent candidate; - marks code around the product, never the accent.`,
    ...parts.map((p) => `  ${around(p) ? "-" : share(p) >= 0.05 && share(p) <= 0.45 ? "*" : " "} ${p.id.padEnd(width)} ${pct(share(p)).padStart(4)}  ${p.name}${around(p) ? `  ${around(p)}, never the accent` : ""}${unplainName(p.name) ? "  ! needs a plain name" : ""}`),
    `plate: ${plate} — ${PLATES[plate].about}.`,
    `legend: the pattern is written; replace <product> and <the accent's plain name>, and delete the leading "…".`,
    `plate kinds: ${PLATE_NAMES.join(", ")}. ground: ${Object.keys(COVER_GROUNDS).join(", ")}. layout: ${COVER_LAYOUTS.join(", ")}. format: ${FORMAT_NAMES.join(", ")}.`,
    `Then: vyo sketch ${out}, open the sketch PNG, act on every finding, then vyo render ${out} --gif.`,
  ];
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/**
 * compose --frame luminous: one SVG drawn for the repo, as a moving Collage or Contour, or as a still print in any
 * luminous style and palette.
 */
function composeLuminous(factsFile, opt, seed) {
  for (const k of ["from", "field", "plate", "look", "crop", "finish", "ground", "layout", "format"]) {
    if (opt[k] !== undefined) throw new Usage(`--${k} has no place on a luminous poster; leave out --${k}`);
  }
  if (opt.theme !== undefined && !LUMINOUS_THEMES.includes(opt.theme)) {
    throw new Usage(`--theme ${opt.theme} is not a luminous theme; use ${LUMINOUS_THEMES.join(" or ")}`);
  }
  if (opt.style !== undefined && !LUMINOUS_STYLES.includes(opt.style)) {
    throw new Usage(`--style ${opt.style} is not a luminous style; use ${LUMINOUS_STYLES.join(", ")}`);
  }
  if (opt.palette !== undefined && !LUMINOUS_PALETTES.includes(opt.palette)) {
    throw new Usage(`--palette ${opt.palette} is not a luminous palette; use ${LUMINOUS_PALETTES.join(", ")}`);
  }
  const lead = opt.theme === undefined && opt.palette === undefined ? "collage" : undefined;
  const asked = { style: opt.style ?? lead, palette: opt.palette, theme: opt.theme };
  asked.motion = startingMotion(asked);
  const resolved = resolveLuminousStyle(asked);
  const { style, palette, isLight } = resolved;
  const problem = paletteError(asked);
  if (problem) throw new Usage(`--palette ${problem}`);
  const theme = opt.theme ?? resolved.theme;
  const accentWord = LUMINOUS_PALETTE_WORDS[palette] ?? (isLight ? "vermilion" : "crimson");
  const engine = luminousEngine(asked);

  const facts = readFacts(factsFile);
  const commit = opt.repo ? git(opt.repo, "%h") : undefined;
  const date = (opt.repo && git(opt.repo, "%cs")) ?? new Date().toISOString().slice(0, 10);
  const parts = partsFromFacts(facts, partOptions(opt.split ? { split: opt.split } : {}));
  if (!parts.length) {
    throw new Failure(`no parts to draw; the scan found no code, so a luminous poster has nothing to refract. Compose a fill poster instead: vyo compose ${factsFile} --from <preset>`);
  }
  if (opt.accent !== undefined) {
    const areaIds = new Set(facts.facts.filter((f) => f.kind === "area").map((f) => f.id));
    if (!accentIds(parts, opt.accent).size && !areaIds.has(opt.accent)) {
      throw new Usage(`--accent ${opt.accent} names no part or area; vyo parts ${factsFile} lists the part ids`);
    }
  }
  const out = opt.out ?? path.join(path.dirname(factsFile), `${facts.repo.name}-poster.json`);
  if (fs.existsSync(out) && !opt.force) {
    throw new Failure(`${out} exists; it may hold your words. Pass --force to replace it with a fresh scaffold`);
  }
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });

  const scaffold = luminousScaffold(facts, {
    commit,
    date,
    accent: opt.accent,
    theme,
    style,
    palette,
    parts,
    split: opt.split?.length ? opt.split : undefined,
    seed,
  });
  fs.writeFileSync(out, JSON.stringify(scaffold, null, 2) + "\n");

  const totalLoc = parts.reduce((s, p) => s + p.loc, 0) || 1;
  const share = (p) => p.loc / totalLoc;
  const around = (p) => aroundProduct(p.id);
  const width = Math.max(...parts.map((p) => p.id.length));
  const sanctuaryNote = scaffold.motion ? "the engine fits the drawing above a fixed caption. Leave subject.sanctuary unset" : isLight
    ? "top-left sanctuary (x 0..540, y 0..252) stays calm for the quiet typography (or set subject.sanctuary)"
    : "left-middle sanctuary (x 0..396, y 392..742) stays quiet for the typography (or set subject.sanctuary)";
  const needsFactsFlag = path.dirname(path.resolve(out)) !== path.dirname(path.resolve(factsFile))
    || path.basename(factsFile) !== `${facts.repo.name}-facts.json`;
  const factsFlag = needsFactsFlag ? ` --facts ${factsFile}` : "";
  const subjectLine = engine === "raster"
    ? `subject.svg: draw one tonally rich subject (viewBox="0 0 840 1190") with broad dark masses, sharp cutouts and internal gradients. Keep the silhouette legible across 93 strokes and reserve a clear pocket for copy.`
    : engine === "collage"
      ? `subject.svg: draw one object on black (viewBox="0 0 840 1190"). Shade broad cool faces and mark the active part red. Choose motion.effect (flight, dissolve, join or trace) and motion.seconds (4–12). Remove motion for classic Collage.`
      : engine === "contour"
        ? `subject.svg: draw one object on black (viewBox="0 0 840 1190"). Use a few broad cool faces with clear gaps between them, because each face becomes its own hill of lines, and make one part red. Choose motion.seconds (4–12). For the still Contour, compose with --palette ${LUMINOUS_CORE_PALETTES[0]} or another core palette.`
        : `subject.svg: draw one evocative soft-lit visual metaphor (viewBox="0 0 840 1190") using <radialGradient>, <linearGradient>, <feGaussianBlur>, carved shadow valleys, and a red focal point. The palette prints it in ${accentWord}.`;
  const microLine = engine !== "core"
    ? `microType: omit or leave [] for ${engine === "contour" ? "the animated contour" : style}. Choose a core style to print labels.`
    : `microType: write 18 to 28 plain phrases ({ text, u, v, style: "core" | "part" | "whisper", source? }). Anchor them to the drawing. Cite supporting files by exact facts.files key.`;
  const lines = [
    `Wrote ${out} (luminous ${style} style, ${palette} palette; ${theme} theme). Replace every value that starts with "…" to author your bespoke poster.`,
    `parts (id, share of the code, scanned name). * marks a good accent candidate; - marks code around the product.`,
    ...parts.map((p) => `  ${around(p) ? "-" : share(p) >= 0.05 && share(p) <= 0.45 ? "*" : " "} ${p.id.padEnd(width)} ${pct(share(p)).padStart(4)}  ${p.name}${around(p) ? `  ${around(p)}` : ""}`),
    `styles: ${LUMINOUS_STYLES.join(", ")}. palettes for ${style}: ${palettesFor(asked).join(", ")}. One SVG renders natively across styles.`,
    subjectLine,
    `sanctuary: ${sanctuaryNote}.`,
    `Trace a real input, decision and outcome in the code. Draw that action in one object. Keep type and labels outside the SVG.`,
    microLine,
    `Then: vyo sketch ${out}${factsFlag}, inspect the sketch PNG, act on every finding, then vyo render ${out}${factsFlag}${scaffold.motion ? " --gif for GIF and MP4 alongside interactive HTML and stills" : ""}.`,
  ];
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/**
 * compose, or compose --frame tiles: read the source once, save what the poster needs from it beside the spec, and write
 * a scaffold whose blanks are the words and the drawing. --keep reads the source again under a spec already filled in.
 */
function composeTiles(factsFile, opt, seed) {
  for (const k of ["from", "field", "plate", "look", "crop", "finish", "style", "palette", "theme", "layout", "format", "accent", "split", "shapes-log"]) {
    if (opt[k] !== undefined) throw new Usage(`--${k} has no place on a tiles poster; leave out --${k}`);
  }
  if (opt.unit !== undefined && !UNIT_NAMES.includes(opt.unit)) throw new Usage(`--unit ${opt.unit} is not a unit; use ${UNIT_NAMES.join(", ")}`);
  if (opt.ground !== undefined && !Object.hasOwn(TILE_GROUNDS, opt.ground)) throw new Usage(`--ground ${opt.ground} is not a tiles ground; use ${Object.keys(TILE_GROUNDS).join(", ")}`);
  if (opt.start !== undefined && opt.passage === undefined) throw new Usage("--start names the first words of a passage; pass --passage <file> with it");
  if (opt.keep && opt.force) throw new Usage("--keep holds on to the words and the drawing and --force replaces them; pass one");
  const facts = readFacts(factsFile);
  if (!opt.repo) throw new Failure("a tiles poster prints lines of the source, so it needs the scanned folder: add --repo <repo>. For a poster made from the scan alone, use --frame luminous --style collage");
  if (!fs.existsSync(opt.repo) || !fs.statSync(opt.repo).isDirectory()) throw new Failure(`--repo ${opt.repo} is not a directory`);
  const out = opt.out ?? path.join(path.dirname(factsFile), `${facts.repo.name}-poster.json`);
  const there = fs.existsSync(out);
  if (there && !opt.force && !opt.keep) throw new Failure(`${out} exists; it may hold your words. Pass --keep to read the source again and keep them, or --force to replace it with a fresh scaffold`);
  if (opt.keep && !there) throw new Failure(`--keep needs a spec to keep, and ${out} does not exist`);
  const old = opt.keep ? readJson(out, "poster spec") : null;
  const region = old?.figure?.regions?.[0];
  if (old && (old.frame !== "tiles" || region?.kind !== "tiles")) throw new Failure(`${out} is not a tiles spec, so --keep has nothing to keep; pass another --out`);

  // What --keep does not name again stays as the spec has it.
  const passage = opt.passage !== undefined ? { file: opt.passage, start: opt.start } : region?.passage ? { file: region.passage.file, start: region.passage.from } : {};
  const data = tilesData(path.resolve(opt.repo), facts, { unit: opt.unit ?? region?.unit, passage });
  const dataName = `${path.basename(out, path.extname(out)).replace(/-poster$/, "").replace(/[^\w. -]/g, "-").replace(/^[^\w]+/, "") || "poster"}-tiles.json`;
  const commit = git(opt.repo, "%h");
  const date = git(opt.repo, "%cs") ?? new Date().toISOString().slice(0, 10);
  let spec;
  if (old) {
    const before = readTiles(out, old, { missing: null });
    const caption = old.figure.texts?.[0];
    if (caption && (!before || caption.text === captionFor(before))) caption.text = captionFor(data);
    const { file, from, ...look } = region.passage ?? {};
    Object.assign(region, { unit: data.unit, data: dataName, passage: { file: data.passage.file, from: data.passage.from, ...look } });
    spec = { ...old, facts: facts.hash, product: { ...old.product, repo: facts.repo.name, ...(commit ? { commit } : {}), date }, ...(opt.ground ? { ground: opt.ground } : {}), ...(seed !== undefined ? { seed } : {}) };
  } else spec = tilesScaffold(facts, data, { file: dataName, commit, date, ground: opt.ground, seed, placeholder: PLACEHOLDER });
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  fs.writeFileSync(path.join(path.dirname(out), dataName), writeData(data));
  fs.writeFileSync(out, JSON.stringify(spec, null, 2) + "\n");

  const n = data.units.length;
  const what = data.unit === "group" ? `${n} groups of up to ${data.per} ${data.of}s` : `${n} ${UNITS[data.unit].noun}${n === 1 ? "" : "s"}`;
  const folders = new Set(data.units.map((u) => u.folder)).size;
  const factsFlag = path.resolve(factsFile) === path.resolve(path.dirname(out), `${facts.repo.name}-facts.json`) ? "" : ` --facts ${factsFile}`;
  const [least, most] = TILE_RANGE;
  if (n > most) warn(`${n} tiles is a lot: over ${most} they get too small to read. Leave out --unit and compose picks one that fits`);
  if (n < least) warn(`${n} tile${n === 1 ? "" : "s"}: ${n < 6 ? "draw the tile area as a rectangle that so few squares can fill" : "keep the tile area small and its edges straight"}${data.unit === "file" ? ", or try --unit function, block or line for more" : ""}`);
  const lines = [
    `${opt.keep ? "Updated" : "Wrote"} ${out} and ${dataName} beside it. Edit only the first: ${opt.keep ? "your words and drawing are as they were" : 'replace every value that starts with "…"'}.`,
    `tiles: ${what}, one tile each, from ${data.files} scanned file${data.files === 1 ? "" : "s"}; ${folders} folder${folders === 1 ? "" : "s"} to colour. --unit ${UNIT_NAMES.join("|")} counts something else.`,
    `passage: ${data.passage.file}, from "${data.passage.from}". ${opt.passage ? "Move it" : "Compose only guessed. Choose the lines that do the project's main job"}: add --keep --passage <file> --start "<its first words>" to this command.`,
    "object: draw one plain object a stranger can name, on a field 36 wide and 40 tall, y down, standing on y 40. Layers paint in order: \"text\" prints the passage, \"tiles\" becomes tiles, \"cut\" removes.",
    `headline: at most 8 plain words over two lines. ground: ${Object.keys(TILE_GROUNDS).join(", ")}. palette: the first colours go to the biggest folders.`,
    `Then: vyo sketch ${out} --strict${factsFlag}, open the sketch PNG, fix what does not read, then vyo render ${out}${factsFlag}.`,
  ];
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/** The data file a tiles spec names, checked against its own hash. `missing: null` returns null when there is none to read. */
function readTiles(specFile, spec, { missing } = {}) {
  const name = spec?.figure?.regions?.[0]?.data;
  const give = (message) => {
    if (missing === null) return null;
    throw new Failure(`${message}; run vyo compose <facts.json> --repo <repo> --keep --out ${specFile}`);
  };
  if (typeof name !== "string" || path.basename(name) !== name || !name.endsWith(".json")) return give("the spec names no data file in figure.regions[0].data");
  const file = path.join(path.dirname(specFile), name);
  if (!fs.existsSync(file)) return give(`cannot read ${file}, the source compose saved for this poster`);
  const data = readJson(file, "tiles data");
  if (data?.version !== 1 || !Array.isArray(data.units) || !data.units.length || typeof data.passage?.text !== "string" || data.hash !== factsHash(data)) return give(`${file} was changed after compose wrote it: its hash does not match its content`);
  return data;
}

function cmdCompose(argv) {
  const { pos, opt } = args(
    argv,
    {
      frame: { type: "string" },
      plate: { type: "string" },
      field: { type: "string" },
      style: { type: "string" },
      palette: { type: "string" },
      look: { type: "string" },
      finish: { type: "string" },
      layout: { type: "string" },
      ground: { type: "string" },
      format: { type: "string" },
      crop: { type: "string" },
      split: { type: "string", multiple: true },
      accent: { type: "string" },
      from: { type: "string" },
      theme: { type: "string" },
      repo: { type: "string" },
      out: { type: "string" },
      force: { type: "boolean" },
      seed: { type: "string" },
      "shapes-log": { type: "string" },
      unit: { type: "string" },
      passage: { type: "string" },
      start: { type: "string" },
      keep: { type: "boolean" },
    },
    1,
  );
  const presets = loadPresets();
  const preset = opt.from === undefined ? undefined : presets[opt.from];
  if (opt.from !== undefined && !preset) throw new Usage(`--from ${opt.from} is not a preset; one of ${Object.keys(presets).join(", ")}`);
  const fieldPreset = preset?.figure.regions.find((r) => r.kind === "field");
  if (fieldPreset) throw new Usage(`--from ${opt.from} is a field preset, drawn from its own scan; use --field ${fieldPreset.field}`);
  if (preset && (opt.field !== undefined || opt.accent !== undefined)) throw new Usage("--field and --accent make a field poster; --from starts from a fill preset. Pass one or the other");
  if (opt.field !== undefined && !FIELDS[opt.field]) throw new Usage(`--field ${opt.field} is not a field; use ${Object.keys(FIELDS).join(" or ")}`);
  let seed;
  if (!preset && opt.seed !== undefined) {
    if (!/^\d+$/.test(opt.seed) || Number(opt.seed) > 2147483647) throw new Usage(`--seed ${opt.seed} is not a whole number from 0 to 2147483647`);
    seed = Number(opt.seed);
  }
  if (preset && opt.style !== undefined) throw new Usage("--style requires a shape field, so leave out --from");
  // With no flag that names a look, a poster is made of tiles. --accent and --split belong to Collage, and still mean it.
  const plain = !preset && ["field", "style", "theme", "palette", "shapes-log", "look", "ground", "layout", "finish", "format", "crop"].every((k) => !opt[k]);
  const onlyGround = !preset && Object.hasOwn(TILE_GROUNDS, opt.ground ?? "") && ["field", "style", "theme", "palette", "shapes-log", "look", "layout", "finish", "format", "crop"].every((k) => !opt[k]);
  const tiles = (plain || onlyGround) && opt.accent === undefined && opt.split === undefined;
  const luminous = LUMINOUS_MOTION[opt.style] || plain;
  const own = ["unit", "passage", "start", "keep"].find((k) => opt[k] !== undefined);
  const frame = opt.frame ?? (own ? "tiles" : opt.plate !== undefined ? "plate" : tiles ? "tiles" : luminous ? "luminous" : preset?.frame ?? "loose");
  if (!FRAMES.includes(frame)) throw new Usage(`--frame ${frame} is not a frame; use ${FRAMES.join(" or ")}`);
  if (frame === "tiles") return composeTiles(pos[0], opt, seed);
  if (own) throw new Usage(`--${own} is for a tiles poster; pass --frame tiles or leave out --${own}`);
  if (frame === "luminous") return composeLuminous(pos[0], opt, seed);
  if (opt.palette !== undefined) throw new Usage("--palette is for --frame luminous; pass --frame luminous or leave out --palette");
  if (frame === "plate") return composePlate(pos[0], opt, seed);
  if (frame === "cover") opt.field ??= "shape";
  shapeOptions(opt);
  if (frame === "cover") return composeCover(pos[0], opt);
  for (const k of ["look", "ground", "format", "crop", "layout", "finish", "plate"]) if (opt[k] !== undefined) throw new Usage(`--${k} is for --frame cover or --frame plate; pass --frame cover, --frame plate, or leave out --${k}`);
  if (opt.field && FIELDS[opt.field].frames && !FIELDS[opt.field].frames.includes(frame)) throw new Usage(`--field ${opt.field} draws only in the ${FIELDS[opt.field].frames.join(" or ")} frame; leave out --frame`);
  if (preset && frame !== preset.frame) throw new Usage(`--from ${opt.from} is a ${preset.frame} preset; the loose frame draws a field, so use --field`);
  const theme = opt.theme ?? preset?.theme ?? "light";
  if (!THEMES.includes(theme)) throw new Usage(`--theme ${theme} is not a theme; use ${THEMES.join(" or ")}`);
  const facts = readFacts(pos[0]);
  let commit;
  let date;
  if (opt.repo) {
    if (!fs.existsSync(opt.repo) || !fs.statSync(opt.repo).isDirectory()) throw new Failure(`--repo ${opt.repo} is not a directory`);
    commit = git(opt.repo, "%h");
    date = git(opt.repo, "%cs");
    if (!commit) warn(`${opt.repo} has no git history; the ${RECORD_FRAMES.includes(frame) ? "record line" : "footer"} will show no commit`);
  } else if (RECORD_FRAMES.includes(frame)) warn(`no --repo, so no commit: the ${frame} frame's record line needs one; set product.commit or compose again with --repo`);
  date ??= new Date().toISOString().slice(0, 10);
  const out = opt.out ?? path.join(path.dirname(pos[0]), `${facts.repo.name}-poster.json`);
  if (fs.existsSync(out) && !opt.force) throw new Failure(`${out} exists; it may hold your words. Pass --force to replace it with a fresh scaffold`);
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const logFile = preset ? null : (opt["shapes-log"] ?? path.join(path.dirname(path.resolve(out)), "recent-shapes.json"));
  let field = preset ? undefined : opt.field;
  const avoided = !preset && field === undefined ? readRecent(logFile).shapes : null;
  const hashKey = parseInt(String(facts.hash).slice(0, 8), 16) || 0;
  // A shape waits for the agent to draw it, so the pick never lands on one; compose offers it instead.
  if (avoided) field = pickField(Object.keys(FIELDS).filter((f) => !FIELDS[f].options.includes("shape") && (!FIELDS[f].frames || FIELDS[f].frames.includes(frame))), avoided, hashKey + avoided.length);
  if (field && FIELDS[field].options.includes("seed") && seed === undefined) seed = (hashKey % 2147483646) + 1;
  if (field && !FIELDS[field].options.includes("seed")) seed = undefined;
  const letter = field === "glyph" ? glyphLetter(facts.repo.name) : undefined;
  // Parts as the style compose writes will draw them: rings and symbols hold fewer than a relief.
  const parts = partsFromFacts(facts, partOptions({ field, ...(field === "shape" ? { style: opt.style ?? DEFAULT_STYLE } : {}), ...(opt.split ? { split: opt.split } : {}) }));
  const partsCommand = [`vyo parts ${pos[0]}`, field && `--field ${field}`, opt.style && `--style ${opt.style}`, ...(opt.split ?? []).map((id) => `--split ${id}`)].filter(Boolean).join(" ");
  if (opt.accent !== undefined && !accentIds(parts, opt.accent).size) throw new Usage(`--accent ${opt.accent} names no part; ${partsCommand} lists the part ids`);
  if (field && !parts.some((p) => p.loc > 0)) throw new Failure(`no parts to draw; the scan found no code. Compose a fill poster instead: vyo compose ${pos[0]} --from <preset> (vyo presets lists them)`);
  const twins = new Set(sameNames(parts).flat());
  const unplain = parts.filter((p) => unplainName(p.name) || twins.has(p));
  const notes = preset ? preset.notes.length : 3;
  const o = { frame, theme, commit, date, floor: floorFor(notes, 1), preset, field, accent: opt.accent, split: opt.split, style: opt.style ?? (field === "shape" ? DEFAULT_STYLE : undefined), parts, seed, letter };
  let space;
  if (RECORD_FRAMES.includes(frame)) {
    const draft = scaffoldSpec(facts, { ...o, places: {} });
    const region = draft.figure.regions[0];
    // The names are placeholders until the agent writes them, so only a name it already gave can be quoted.
    o.accentNames = regionParts(region, facts).filter((p) => p.hot && !p.name.startsWith(PLACEHOLDER)).map((p) => p.name);
    // A shape is not drawn yet, so its words carry no coordinates: the engine places them around it.
    if (field === "shape") o.places = { label: {}, headline: {}, legend: {}, paragraph: {} };
    else {
      // Lay the field out on its own sheet, then fill the corners it leaves.
      space = fieldSpace(draft, facts);
      o.places = scaffoldPlaces(space.corners, space.accent, parts.length, frame);
    }
  }
  fs.writeFileSync(out, JSON.stringify(scaffoldSpec(facts, o), null, 2) + "\n");
  if (logFile && field) recordShape(logFile, field);
  const from = preset ? `the ${opt.from} preset's geometry and its words taken out` : `a ${field} field of ${parts.length} parts${opt.accent ? ` with ${opt.accent} in the accent` : ""}`;
  const lines = [
    ...(avoided ? [`picked ${field} (avoided recent: ${avoided.length ? avoided.join(", ") : "none"})`] : []),
    `Wrote ${out}: a scaffold with ${from}. Replace every "…" value, then run vyo sketch ${out}, adjust, sketch again, then vyo render ${out}`,
    ...(field ? [`${partsCommand} lists the parts: pick the accent by its id and give every part a plain name in names${unplain.length ? ` (${unplain.length} flagged by vyo parts must not keep their scanned name)` : ""}.`] : []),
    ...(avoided ? [`Or draw the object yourself: compose again with --field shape --style ${Object.keys(SHAPE_STYLES).join("|")} when one thing a stranger names in a second stands for the product.`] : []),
    ...(RECORD_FRAMES.includes(frame) ? looseNotes(field, space, frame) : authoringNotes(notes, field)),
  ];
  process.stdout.write(lines.join("\n") + "\n");
  return 0;
}

/**
 * The facts file a spec was written for: --facts, or <repo>-facts.json beside the spec. A tiles spec also brings the
 * data compose saved, as `tiles`; that alone can draw it, so its facts file is only needed to check the counts.
 */
function factsFor(specFile, spec, opt) {
  if (spec?.frame === "tiles") {
    const tiles = readTiles(specFile, spec);
    const beside = path.join(path.dirname(specFile), `${spec.product?.repo}-facts.json`);
    if (opt.facts !== undefined || fs.existsSync(beside)) return { ...readFacts(opt.facts ?? beside), tiles };
    return { version: 1, hash: tiles.facts, repo: { name: tiles.repo }, facts: [], files: {}, tiles, dataOnly: true };
  }
  const repo = spec && spec.product && typeof spec.product.repo === "string" ? spec.product.repo : null;
  const file = opt.facts ?? (repo ? path.join(path.dirname(specFile), `${repo}-facts.json`) : null);
  if (!file) throw new Failure("product.repo is missing, so the facts file cannot be found; pass --facts");
  if (opt.facts === undefined && !fs.existsSync(file)) throw new Failure(`cannot read ${file}: ENOENT; if the facts file has another name or place, pass --facts <path>`);
  return readFacts(file);
}

/**
 * A cover's sketch: every spec error at once, then, when the shape and the ground can be drawn, the still in
 * numbers and as a PNG, with every finding the still and the shell give. Placeholder names sketch as the scanned ones.
 */
function coverSketch(file, spec, opt, print) {
  const errors = validateSpec(spec);
  // compose wrote the commit and the date; a spec rewritten by hand loses them, so say the exact values to put back.
  const p = spec?.product;
  if (p && typeof p === "object" && (p.commit === undefined || p.date === undefined)) {
    const repo = path.dirname(path.dirname(path.resolve(file)));
    // Only the repo the spec names: a spec kept elsewhere must not borrow another repo's commit.
    const [commit, date] = path.basename(repo) === p.repo ? [git(repo, "%h"), git(repo, "%cs")] : [];
    print(
      commit
        ? `✗ record: product has no ${p.commit === undefined ? "commit" : "date"}, which compose wrote; set "commit": "${commit}" and "date": "${date}" in product, and edit the spec compose writes in place next time\n`
        : `✗ record: product has no ${p.commit === undefined ? "commit" : "date"}, which compose wrote; run git -C <repo> log -1 --format=%h and --format=%cs and set them as "commit" and "date" in product\n`,
    );
  }
  const drawable = !errors.some((e) => /^(version|frame|product|ground|figure:|figure\.regions(\[0\])?(:|\.(kind|field|shape|strata|solid|turn|split|accent))|figure\.texts(:|\[\d+\]\.role))/.test(e) && !/\.names\[/.test(e));
  for (const e of errors) print(`✗ spec: ${e}\n`);
  if (!drawable) {
    print("Fix the ✗ spec lines above, then sketch again: the cover cannot be drawn until its shape, ground and parts are valid.\n");
    return 1;
  }
  const facts = factsFor(file, spec, opt);
  const region = spec.figure.regions[0];
  const names = Object.fromEntries(Object.entries(region.names ?? {}).filter(([, n]) => typeof n === "string" && !n.trim().startsWith(PLACEHOLDER)));
  const legend = spec.figure.texts.find((t) => t.role === "legend");
  const drawn = {
    ...spec,
    headline: typeof spec.headline === "string" ? spec.headline : "",
    figure: { ...spec.figure, regions: [{ ...region, names }], texts: [{ ...legend, text: typeof legend?.text === "string" ? legend.text : "" }] },
  };
  print(coverSketchLines(drawn, facts).join("\n") + "\n");
  const presets = loadPresets();
  const findings = coverSketchFindings(drawn, facts);
  for (const c of CHECKS.filter((x) => x.frames?.includes("cover") || !x.frames)) {
    if (c.id === "spec") continue;
    const messages = c.id.startsWith("cover-") ? findings[c.id] : c.stage === "spec" ? c.run({ spec: c.id.startsWith("shape-") ? drawn : spec, facts, presets }) : [];
    for (const m of messages) print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
  }
  const png = path.join(path.dirname(file), `${spec.product.repo}-sketch.png`);
  fs.writeFileSync(png, coverSketchImage(drawn, facts));
  print(`sketch PNG: ${path.resolve(png)}, the still at a third of its size with the orange in place; open it and check it reads as the object\n`);
  return 0;
}

/**
 * A plate's sketch: every spec error at once, then, when the plate kind and ground can be drawn, its geometry
 * summary, spec-stage checks, and a 1/3-scale PNG preview. Placeholder names sketch as their scanned names.
 */
function plateSketch(file, spec, opt, print) {
  const errors = validateSpec(spec);
  const p = spec?.product;
  if (p && typeof p === "object" && (p.commit === undefined || p.date === undefined)) {
    const repo = path.dirname(path.dirname(path.resolve(file)));
    const [commit, date] = path.basename(repo) === p.repo ? [git(repo, "%h"), git(repo, "%cs")] : [];
    print(
      commit
        ? `✗ record: product has no ${p.commit === undefined ? "commit" : "date"}, which compose wrote; set "commit": "${commit}" and "date": "${date}" in product, and edit the spec compose writes in place next time\n`
        : `✗ record: product has no ${p.commit === undefined ? "commit" : "date"}, which compose wrote; run git -C <repo> log -1 --format=%h and --format=%cs and set them as "commit" and "date" in product\n`,
    );
  }
  const drawable = !errors.some(
    (e) => /^(version|frame|product|ground|layout|format|figure\.regions(\[0\])?(:|\.(kind|plate|split|accent|seed|minShare|maxParts))|figure\.texts(:|\[\d+\]\.role))/.test(e) && !/\.names\[/.test(e),
  );
  for (const e of errors) print(`✗ spec: ${e}\n`);
  if (!drawable) {
    print("Fix the ✗ spec lines above, then sketch again: the plate cannot be drawn until its kind, ground and parts are valid.\n");
    return 1;
  }
  const facts = factsFor(file, spec, opt);
  const region = spec.figure.regions[0];
  const names = Object.fromEntries(Object.entries(region.names ?? {}).filter(([, n]) => typeof n === "string" && !n.trim().startsWith(PLACEHOLDER)));
  const legend = spec.figure.texts.find((t) => t.role === "legend");
  const drawn = { ...spec, figure: { ...spec.figure, regions: [{ ...region, names }], texts: [{ ...legend, text: typeof legend?.text === "string" ? legend.text : "" }] } };
  print(plateSketchLines(drawn, facts).join("\n") + "\n");
  const presets = loadPresets();
  for (const c of CHECKS.filter((x) => x.stage === "spec" && x.id !== "spec" && (!x.frames || x.frames.includes("plate")))) {
    for (const m of c.run({ spec, facts, presets })) print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
  }
  const png = path.join(path.dirname(file), `${spec.product.repo}-sketch.png`);
  fs.writeFileSync(png, plateSketchImage(drawn, facts));
  print(`sketch PNG: ${path.resolve(png)}, the ${region.plate} plate at a third of its size; open it and check the composition\n`);
  return 0;
}

/**
 * A luminous poster's sketch: every spec error and pre-render finding, plus a quick Chromium sketch PNG
 * `<stem>-sketch.png` whenever `subject.svg` is authored (not a placeholder) and passes SVG safety checks.
 */
async function luminousSketch(file, spec, opt, print) {
  const errors = validateSpec(spec);
  for (const e of errors) print(`✗ spec: ${e}\n`);

  const region = spec?.figure?.regions?.find((r) => r && r.kind === "luminous");
  const structBad = errors.some((e) => /^(version|frame|theme|style|palette|motion\b|product\.repo|figure(:|\.regions(\[0\])?(:|\.kind)))/.test(e));
  if (structBad || !region) {
    print("Fix the ✗ spec lines above, then sketch again.\n");
    return 1;
  }

  const facts = factsFor(file, spec, opt);
  print(luminousSketchText(spec, facts));

  const presets = loadPresets();
  for (const c of CHECKS.filter((x) => x.stage === "spec" && x.id !== "spec" && (!x.frames || x.frames.includes("luminous")))) {
    for (const m of c.run({ spec, facts, presets })) print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
  }

  const svgStr = typeof region.subject?.svg === "string" ? region.subject.svg : "";
  const svgError = errors.some((e) => e.startsWith("figure.regions[0].subject.svg") || e.startsWith("figure.regions[0].subject.refractMaskSvg"));
  const svgAuthored = svgStr.trim().length > 0 && !svgStr.trim().startsWith(PLACEHOLDER) && !svgError;

  if (!svgAuthored) {
    print("sketch PNG: skipped (subject.svg is still a placeholder or invalid); author subject.svg and run vyo sketch again.\n");
    return 0;
  }

  const stem = path.basename(file, path.extname(file));
  const pngPath = path.join(path.dirname(file), `${stem}-sketch.png`);
  const legend = spec.figure?.texts?.find((t) => t?.role === "legend");
  const drawn = {
    ...spec,
    product: {
      ...spec.product,
      name: typeof spec.product?.name === "string" && !spec.product.name.trim().startsWith(PLACEHOLDER) ? spec.product.name : facts.repo.name,
    },
    headline: typeof spec.headline === "string" && !spec.headline.trim().startsWith(PLACEHOLDER) ? spec.headline : `${facts.repo.name} poster`,
    figure: {
      ...spec.figure,
      regions: [
        {
          ...region,
          microType: (region.microType ?? []).filter((m) => m && typeof m.text === "string" && !m.text.trim().startsWith(PLACEHOLDER)),
        },
      ],
      texts: [
        {
          role: "legend",
          id: legend?.id ?? "legend",
          text: typeof legend?.text === "string" && !legend.text.trim().startsWith(PLACEHOLDER) ? legend.text : "",
        },
      ],
    },
  };

  try {
    const html = buildPage(drawn, facts);
    const page = await renderLuminousSketch({ html, pngPath });
    if (page.luminous) {
      const m = page.luminous;
      const made = m.tonalRichness
        ? `tonal=${m.tonalRichness.activeBins} bins / ${pct(m.tonalRichness.midToneRatio)} mid-tones, sanctuary collisions=${m.sanctuaryCollisions}, microType=${m.microPlaced}/${m.microRequested}`
        : `${m.lines} lines on ${m.faces} faces`;
      print(`metrics: lit=${pct(m.litShare)}, accent=${pct(m.accentShare)}, ${made}\n`);
    }
    for (const c of CHECKS.filter((x) => x.stage === "page" && x.frames?.includes("luminous"))) {
      for (const m of c.run({ spec: drawn, facts, presets, page })) {
        print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
      }
    }
    print(`sketch PNG: ${path.resolve(pngPath)}, inspect the silhouette, accent and caption at thumbnail size\n`);
  } catch (e) {
    if (e instanceof NoBrowser) {
      warn(`sketch PNG skipped (${e.message})`);
    } else {
      throw e;
    }
  }
  return 0;
}

/** A tiles poster's sketch: every rule that needs no browser, the layout in numbers, and the art as a PNG with no words. */
function tilesSketch(file, spec, opt, print) {
  const errors = validateSpec(spec);
  for (const e of errors) print(`✗ spec: ${e}\n`);
  // The words can wait for render; the drawing, the unit and the data cannot.
  const waits = /^(headline|product\.|palette: |source|audience|figure\.texts\[0\]\.text|figure\.regions\[0\]\.object\.note)/;
  if (errors.some((e) => !waits.test(e) || /^palette/.test(e))) {
    print("sketch PNG: skipped until the ✗ spec lines above are fixed: the object is not drawn yet, or cannot be read.\n");
    return 1;
  }
  const facts = factsFor(file, spec, opt);
  if (facts.dataOnly) print(`! facts: no facts file beside the spec, so the counts rest on ${spec.figure.regions[0].data} alone; pass --facts to check them against the scan\n`);
  const { object } = spec.figure.regions[0];
  const s = objectStats(object);
  print(`object: ${Math.round(s.width)} by ${Math.round(s.height)} units, ${pct(s.share)} of the field, ${pct(s.tiles / (s.text + s.tiles || 1))} of it tiles\n`);
  let image;
  try {
    const layout = tilesOf(spec, facts);
    const sizes = [...new Set(layout.tiles.map((t) => t.s))].sort((a, b) => a - b).map((n) => `${layout.tiles.filter((t) => t.s === n).length} of ${n}x${n}`);
    print(`tiles: ${layout.count} on a grid of ${layout.grid.columns} columns, ${Math.round(layout.cell)}px a cell: ${sizes.join(", ")}\n`);
    print(`letters: ${layout.letters.length} of ${spec.figure.regions[0].passage.file}, ${Math.round(layout.cell * 0.56)}px tall on the ${TILE_PAGE.width}px sheet\n`);
    image = tilesImage(spec, facts);
  } catch (e) {
    if (!(e instanceof TilesFailure)) throw e;
    image = objectImage(spec);
  }
  const headline = Array.isArray(spec.headline) ? spec.headline.map((l) => (typeof l === "string" && !l.trim().startsWith(PLACEHOLDER) ? l : " ")) : [" "];
  const drawn = { ...spec, headline: headline.length ? headline : [" "] };
  for (const c of CHECKS.filter((x) => x.stage === "spec" && x.id !== "spec" && (!x.frames || x.frames.includes("tiles")))) {
    for (const m of c.run({ spec: c.id === "tiles-type" ? drawn : spec, facts, presets: {} })) print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
  }
  const png = path.join(path.dirname(file), `${path.basename(file, path.extname(file))}-sketch.png`);
  fs.writeFileSync(png, image);
  print(`sketch PNG: ${path.resolve(png)}, the art with no words; open it and ask whether a stranger could name the object\n`);
  return 0;
}

async function cmdSketch(argv) {
  const { pos, opt } = args(argv, { facts: { type: "string" }, strict: { type: "boolean" } }, 1);
  const spec = readJson(pos[0], "poster spec");
  let failed = false;
  const print = (text) => {
    if (/^✗ /m.test(text)) failed = true;
    process.stdout.write(text);
  };
  const special = new Map([["cover", coverSketch], ["plate", plateSketch], ["luminous", luminousSketch], ["tiles", tilesSketch]]).get(spec?.frame);
  if (special) {
    const code = await special(pos[0], spec, opt, print);
    return opt.strict && failed ? 1 : code;
  }
  // Placeholder words and copy rules wait for render; the sketch needs the geometry, the texts and the notes count.
  // A drawn shape is geometry too, so its placeholder blocks the sketch.
  const blocking = validateSpec(spec).filter(
    (e) => /^(spec:|frame:|theme:|figure\.(regions|texts)|figure:|notes:|notBuilt:|version|product|headline: missing)/.test(e) && (/\.shape/.test(e) || !/still the placeholder|: (jargon|a file path|a "01|a middle dot|a typed )/.test(e)),
  );
  if (blocking.length) {
    for (const e of blocking) fail(`spec: ${e}`);
    return 1;
  }
  const fields = spec.figure.regions.some((r) => r.kind === "field");
  const facts = fields ? factsFor(pos[0], spec, opt) : undefined;
  print(sketch(spec, facts));
  // Every rule that needs no browser runs here too, so a wording error costs no render. The shape checks are
  // already among the sketch's own lines, measured on its layout.
  for (const e of validateSpec(spec).filter((x) => !blocking.includes(x))) print(`✗ spec: ${e}\n`);
  if (facts) {
    const frame = spec.frame ?? "loose";
    for (const c of CHECKS.filter((x) => x.stage === "spec" && x.id !== "spec" && !x.id.startsWith("shape-") && (!x.frames || x.frames.includes(frame)))) {
      for (const m of c.run({ spec, facts, presets: loadPresets() })) print(`${c.level === "fail" ? "✗" : "!"} ${c.id}: ${m}\n`);
    }
  }
  const image = fields && sketchImage(spec, facts);
  if (image) {
    const file = path.join(path.dirname(pos[0]), `${spec.product.repo}-sketch.png`);
    fs.writeFileSync(file, image);
    print(`sketch PNG: ${path.resolve(file)}, the silhouette at a third of its size with its shading; open it and check it reads as the object\n`);
  }
  return opt.strict && failed ? 1 : 0;
}

function report(found) {
  for (const f of found) (f.level === "fail" ? fail : warn)(`${f.id}: ${f.message}`);
  return found.filter((f) => f.level === "fail").length;
}

function outputStem(specFile, spec) {
  return spec?.frame === "luminous" || spec?.frame === "tiles"
    ? path.basename(specFile, path.extname(specFile))
    : `${spec.product.repo}-poster`;
}

/** What to do about --gif on a luminous still. */
function gifNeedsMotion({ style, palette }) {
  if (!LUMINOUS_MOTION[style]) return "render --gif needs a style that moves; set style to collage or contour and add its motion, or leave out --gif";
  const print = style === "contour" && palette !== "prism" ? " and palette prism" : "";
  return `render --gif needs motion on the spec; add motion ${motionText(style)}${print}, or leave out --gif`;
}

async function poster(specFile, opt, outDir, files) {
  const spec = readJson(specFile, "poster spec");
  if (files.gif && spec?.frame === "tiles") throw new Failure("a tiles poster is a still, so --gif has nothing to move; render it without --gif, or compose a Collage or Contour for a loop");
  const facts = factsFor(specFile, spec, opt);
  const input = { spec, facts, presets: loadPresets() };
  const specFails = report(runChecks("spec", input));
  if (specFails) return { fails: specFails };
  if (files.gif && !spec.motion) {
    throw new Failure(
      spec.frame === "luminous"
        ? gifNeedsMotion(spec)
        : "render --gif needs motion on the spec: { kind, frames, fps }",
    );
  }
  const base = path.join(outDir, outputStem(specFile, spec));
  let html;
  try {
    html = buildPage(spec, facts);
  } catch (e) {
    throw new Failure(e.message);
  }
  const svg = buildSvg(spec, facts);
  const page = await renderPage({ html, svg, base, motion: spec.motion ?? null, sheet: sheetFor(spec), ...files });
  return { fails: report(runChecks("page", { ...input, page })), base, svg: !!svg };
}

async function cmdRender(argv) {
  const { pos, opt } = args(
    argv,
    { facts: { type: "string" }, out: { type: "string" }, "no-png": { type: "boolean" }, "no-pdf": { type: "boolean" }, gif: { type: "boolean" }, paper: { type: "string", default: "fit" } },
    1,
  );
  if (!PAPERS.includes(opt.paper)) throw new Usage(`--paper must be ${PAPERS.join(", ")}`);
  const outDir = opt.out ?? path.dirname(pos[0]);
  const { fails, base, svg } = await poster(pos[0], opt, outDir, { png: !opt["no-png"], pdf: !opt["no-pdf"], gif: !!opt.gif, paper: opt.paper });
  const code = fails ? 1 : 0;
  const made = base ? [".html", ...(svg ? [".svg"] : []), ...(opt["no-png"] ? [] : [".png", "-thumb.png"]), ...(opt["no-pdf"] ? [] : [".pdf"]), ...(opt.gif ? [".gif", ".mp4"] : [])]
    .map((suffix) => base + suffix).filter(fs.existsSync) : [];
  if (made.length) process.stdout.write(`${code ? "Wrote, with failures" : "Wrote"}: ${made.join(", ")}\n`);
  if (!code) process.stdout.write("PASS\n");
  else err(`POSTER NOT FINISHED: fix the ${fails} ✗ line${fails === 1 ? "" : "s"} above, then run vyo render again.${made.length ? " Any files written above are a failed draft, not the result." : ""}`);
  return code;
}

/** Render 2+ poster/cover/plate specs and tile them horizontally on paper into <out>.png (and <out>.gif/.mp4 with --gif). */
async function cmdSeries(argv) {
  let parsed;
  try {
    parsed = parseArgs({ args: argv, options: { out: { type: "string" }, gif: { type: "boolean" }, gap: { type: "string", default: "24" } }, allowPositionals: true });
  } catch (e) {
    throw new Usage(e.message);
  }
  const files = parsed.positionals;
  const opt = parsed.values;
  if (files.length < 2) throw new Usage("series needs at least 2 spec files");
  if (!opt.out) throw new Usage("series needs --out <base> (writes <base>.png, and with --gif <base>.gif and <base>.mp4)");
  const gap = Math.max(0, Math.min(80, Number(opt.gap) || 24));
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-series-"));
  try {
    const pngs = [];
    const mp4s = [];
    const pad = String(files.length).padStart(2, "0");
    const prepared = files.map((specFile, i) => {
      const spec = readJson(specFile, "poster spec");
      const facts = factsFor(specFile, spec, {});
      if ((spec.frame === "cover" || spec.frame === "plate") && !spec.series) spec.series = `${String(i + 1).padStart(2, "0")}/${pad}`;
      const subDir = path.join(tmp, `s${i}`);
      fs.mkdirSync(subDir, { recursive: true });
      const tmpSpec = path.join(subDir, path.basename(specFile));
      fs.writeFileSync(tmpSpec, JSON.stringify(spec, null, 2));
      const tmpFacts = facts.dataOnly ? undefined : path.join(subDir, `${spec.product.repo}-facts.json`);
      if (facts.tiles) fs.copyFileSync(path.join(path.dirname(specFile), spec.figure.regions[0].data), path.join(subDir, spec.figure.regions[0].data));
      const { tiles, dataOnly, ...scan } = facts;
      if (tmpFacts) fs.writeFileSync(tmpFacts, JSON.stringify(scan));
      const stem = outputStem(tmpSpec, spec);
      return { spec, facts, subDir, tmpSpec, tmpFacts, base: path.join(subDir, stem) };
    });

    const allLuminous = !opt.gif && prepared.every((p) => p.spec.frame === "luminous");
    if (allLuminous) {
      const presets = loadPresets();
      for (const p of prepared) {
        const specFails = report(runChecks("spec", { spec: p.spec, facts: p.facts, presets }));
        if (specFails) return 1;
      }
      const pages = await renderLuminousBatch(
        prepared.map((p) => ({ spec: p.spec, facts: p.facts, base: p.base })),
        { png: true, pdf: false, paper: "fit" },
      );
      for (let i = 0; i < prepared.length; i++) {
        const p = prepared[i];
        const fails = report(runChecks("page", { spec: p.spec, facts: p.facts, presets, page: pages[i] }));
        if (fails) return 1;
        pngs.push(`${p.base}.png`);
      }
    } else {
      const ok = await withBrowser(async (browser) => {
        for (const p of prepared) {
          const { fails } = await poster(p.tmpSpec, { facts: p.tmpFacts }, p.subDir, { png: true, pdf: false, gif: !!opt.gif, paper: "fit", browser });
          if (fails) return false;
          pngs.push(`${p.base}.png`);
          if (opt.gif) mp4s.push(`${p.base}.mp4`);
        }
        return true;
      });
      if (!ok) return 1;
    }
    const base = path.resolve(opt.out.replace(/\.png$/i, ""));
    fs.mkdirSync(path.dirname(base), { recursive: true });
    const runFfmpeg = (a, what) => {
      const r = spawnSync("ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", ...a], { encoding: "utf8" });
      if (r.error?.code === "ENOENT") throw new GifFailure("vyo series needs ffmpeg on PATH");
      if (r.error || r.status !== 0) throw new GifFailure(`ffmpeg could not tile ${what}: ${(r.stderr || r.error?.message || `exit ${r.status}`).trim()}`);
    };
    const n = pngs.length;
    const h = 1190;
    const padColor = "#EAE8E2";
    const scalePad = (i) => `[${i}:v]scale=-2:${h}:flags=lanczos,pad=iw+${i === 0 ? gap * 2 : gap}:ih+${gap * 2}:${i === 0 ? gap : 0}:${gap}:color=${padColor}[v${i}]`;
    const filter = `${pngs.map((_, i) => scalePad(i)).join(";")};${pngs.map((_, i) => `[v${i}]`).join("")}hstack=inputs=${n}`;
    runFfmpeg([...pngs.flatMap((p) => ["-i", p]), "-filter_complex", filter, `${base}.png`], "series PNG");
    const made = [`${base}.png`];
    if (opt.gif && mp4s.every((m) => fs.existsSync(m))) {
      const gh = 540;
      const gGap = Math.round((gap * gh) / h);
      const vScale = (i) => `[${i}:v]fps=12,trim=duration=3.5,setpts=PTS-STARTPTS,scale=-2:${gh}:flags=area,pad=iw+${i === 0 ? gGap * 2 : gGap}:ih+${gGap * 2}:${i === 0 ? gGap : 0}:${gGap}:color=${padColor}[v${i}]`;
      const vFilter = `${mp4s.map((_, i) => vScale(i)).join(";")};${mp4s.map((_, i) => `[v${i}]`).join("")}hstack=inputs=${n}:shortest=1`;
      runFfmpeg([...mp4s.flatMap((p) => ["-stream_loop", "-1", "-i", p]), "-filter_complex", `${vFilter},split[a][b];[a]palettegen=max_colors=48:stats_mode=full[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`, "-loop", "0", `${base}.gif`], "series GIF");
      runFfmpeg([...mp4s.flatMap((p) => ["-stream_loop", "-1", "-i", p]), "-filter_complex", vFilter, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "20", "-movflags", "+faststart", `${base}.mp4`], "series MP4");
      made.push(`${base}.gif`, `${base}.mp4`);
    }
    process.stdout.write(`Wrote: ${made.join(", ")}\nPASS\n`);
    return 0;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

async function cmdCheck(argv) {
  const { pos, opt } = args(argv, { facts: { type: "string" } }, 1);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-check-"));
  try {
    const { fails } = await poster(pos[0], opt, tmp, { png: false, pdf: false });
    const code = fails ? 1 : 0;
    if (!code) process.stdout.write("PASS\n");
    return code;
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
}

function cmdInit(argv) {
  const { opt } = args(argv, { cursor: { type: "boolean" }, claude: { type: "boolean" }, codex: { type: "boolean" }, dir: { type: "string", default: "." } }, 0);
  const repo = path.resolve(opt.dir);
  if (!fs.existsSync(repo) || !fs.statSync(repo).isDirectory()) throw new Failure(`${opt.dir} is not a directory`);
  const editors = chooseEditors(repo, Object.keys(EDITORS).filter((e) => opt[e]));
  for (const f of init(repo, { editors, codex: !!opt.codex })) process.stdout.write(`Wrote ${path.join(repo, f)}\n`);
  return 0;
}

const COMMANDS = { init: cmdInit, scan: cmdScan, show: cmdShow, parts: cmdParts, presets: cmdPresets, shapes: cmdShapes, compose: cmdCompose, sketch: cmdSketch, render: cmdRender, series: cmdSeries, check: cmdCheck };

export async function main(argv) {
  const [cmd, ...rest] = argv;
  if (cmd === "help" || cmd === "-h" || cmd === "--help") {
    process.stdout.write(USAGE + "\n");
    return 0;
  }
  const run = COMMANDS[cmd];
  try {
    if (!run) throw new Usage(cmd ? `unknown command: ${cmd}` : "");
    return await run(rest);
  } catch (e) {
    if (e instanceof Usage) {
      if (e.message) err(e.message);
      err(USAGE);
      return 2;
    }
    if (e instanceof Failure || e instanceof NoBrowser || e instanceof GifFailure || e instanceof PageFailure || e instanceof MaskFailure || e instanceof TilesFailure) {
      fail(e.message);
      return 1;
    }
    throw e;
  }
}

const isMain = process.argv[1] && pathToFileURL(fs.realpathSync(process.argv[1])).href === import.meta.url;
if (isMain) {
  main(process.argv.slice(2)).then(
    (code) => process.exit(code),
    (e) => {
      fail(e && e.stack ? e.stack : String(e));
      process.exit(1);
    },
  );
}
