// The poster spec: the one file the agent writes. Pure validation, no I/O, no text measuring.
import { isJargon } from "./jargon.mjs";
import { SHEET, FORMAT_NAMES, SHAPE_KEYS, parsePath, flattenPath } from "./geometry.mjs";
import { FIELDS } from "./fields/index.mjs";
import { WAVE } from "./fields/wave.mjs";
import { SHAPE_STYLES, DEFAULT_STYLE } from "./fields/shape.mjs";
import { RINGS } from "./fields/shape-rings.mjs";
import { SHAPE_KINDS, opKind, shapeMask } from "./mask.mjs";
// Loads a traced shape's image for shapeMask, in Node.
import "./png-mask.mjs";
import { paletteError, resolveLuminousStyle, startingMotion } from "./luminous/palettes.mjs";
import { ROLES as FRAME_ROLES, FRAMES, RECORD_FRAMES, LUMINOUS_THEMES, LUMINOUS_STYLES, LUMINOUS_PALETTES, LUMINOUS_PALETTE_WORDS, LUMINOUS_MOTION, luminousEngine, motionText, frameOf, sizeRange, LIST } from "./frame.mjs";
import { SILHOUETTES, SILHOUETTE_NAMES } from "./silhouettes.mjs";
import { COVER_GROUNDS, COVER_STRATA, COVER_LOOKS, COVER_CROPS, COVER_SOLID_KINDS, COVER_LAYOUTS, COVER_FINISHES, coverLegend } from "./cover.mjs";
import { PLATES, PLATE_NAMES } from "./plates/index.mjs";
import { checkTiles } from "./tiles/rules.mjs";

/**
 * @typedef {"soft" | "mid" | "ink" | "cold" | "cool"} ToneName
 * @typedef {ToneName | ToneName[]} Tone  a name, or 2 or 3 stops from the region's top row to its bottom row
 * @typedef {{ profile: [number, number, number][] } | { ellipse: { cx: number, cy: number, rx: number, ry: number } }
 *         | { polygon: [number, number][] } | { path: string }} Shape
 * @typedef {Shape & { kind: "fill", id: string, holes?: Shape[], words: string[], tone: Tone, caps?: boolean,
 *                     band?: 1 | 2 | 3 | 4, size?: 7 | 8 | 9 | 10 | 11 | 12, hot?: boolean }} FillRegion
 * @typedef {{ kind: "dots", id: string, lines: string[], x: number, y: number, cell: number, tones: (ToneName | "hot")[] }} DotsRegion
 * @typedef {{ kind: "field", id: string, field: keyof typeof FIELDS, fits: string, accent?: string, names?: Record<string, string>,
 *             sentence?: string, every?: number, seed?: number, letter?: string, symbols?: boolean, minShare?: number, maxParts?: number }} FieldRegion  drawn from facts.json at render
 * @typedef {{ kind: "plate", id: string, plate: "topo" | "blueprint", accent?: string, names?: Record<string, string>,
 *             split?: string[], minShare?: number, maxParts?: number, seed?: number }} PlateRegion
 * @typedef {{ role: string, id: string, text?: string, x: number, y: number, w: number, size?: number,
 *             align?: "left" | "right" | "center", hot?: boolean, parts?: true, items?: string[] }} Text  roles per frame in lib/frame.mjs
 * @typedef {{
 *   version: 3,
 *   frame?: "loose" | "swiss" | "signal" | "cover" | "plate" | "luminous" | "tiles",  loose unless it says another; a tiles spec has its own fields (tiles/rules.mjs)
 *   facts: string,
 *   product: { name: string, repo: string, commit?: string, date: string },
 *   theme: "light" | "dark" | "obsidian" | "alabaster",
 *   style?: "obsidian" | "alabaster" | "optics" | "riso" | "contour",
 *   palette?: "crimson" | "pine" | "abyss" | "vermilion" | "cobalt",
 *   accent?: string,
 *   headline: string,
 *   hot?: string,  required unless the figure has a field or plate; refused on a plate
 *   figure: { fits?: string, regions: (FillRegion | DotsRegion | FieldRegion | PlateRegion)[], texts: Text[] },  fits on the field region when there is one
 *   record?: "bottom" | "left",  loose only: where the record line goes; the engine picks when absent
 *   notes?: { title: string, text: string }[],  swiss only
 *   notBuilt?: string[],  swiss only
 *   audience?: string,
 * }} Spec
 */

export const PLACEHOLDER = "…";
export const LIMITS = {
  name: 24, headline: 72, hot: 24, noteTitle: 24, noteText: 220, notBuilt: 6, notBuiltItem: 32, audience: 40,
  fits: 160, regions: 6, texts: 14, words: [2, 14], word: 24, lines: [2, 4], line: 5,
  profile: [3, 24], polygon: [3, 40], holes: 4, path: 4000, fields: 1, partName: 24, sentence: 40, every: [2, 20], minShare: [0, 0.2], maxParts: [2, 24], ops: 24, fit: [0.05, 3], centre: [-0.5, 1.5],
  luminousSvgBytes: 65536, luminousConcept: 220, microType: [6, 36], microText: 28,
};
export const TONES = ["soft", "mid", "ink", "cold", "cool"];
export const DOT_TONES = [...TONES, "hot"];
export const THEMES = ["light", "dark"];
export const MICRO_STYLES = ["core", "part", "whisper"];
// Block names the footer and the record use; a figure text cannot take one.
const RESERVED = ["note", "counts", "notBuilt", "provenance", "credit", "record"];

// Keys that only some kinds of field take, like the wave's sentence.
const FIELD_OPTIONS = [...new Set(Object.values(FIELDS).flatMap((f) => f.options))];
const KEYS = {
  spec: ["version", "frame", "facts", "product", "theme", "style", "palette", "accent", "headline", "hot", "figure", "record", "notes", "notBuilt", "audience", "motion", "ground", "series", "look", "crop", "format", "layout", "finish"],
  product: ["name", "repo", "commit", "date"],
  note: ["title", "text"],
  figure: ["fits", "regions", "texts"],
  fill: ["kind", "id", ...SHAPE_KEYS, "holes", "words", "tone", "caps", "band", "size", "hot"],
  dots: ["kind", "id", "lines", "x", "y", "cell", "tones"],
  field: ["kind", "id", "field", "fits", "accent", "names", "minShare", "maxParts", ...FIELD_OPTIONS],
  plate: ["kind", "id", "plate", "accent", "names", "split", "minShare", "maxParts", "seed"],
  luminous: ["kind", "id", "accent", "split", "seed", "subject", "microType"],
  luminousSubject: ["concept", "svg", "refractMaskSvg", "refractStrength", "sanctuary"],
  luminousSanctuary: ["x", "y", "w", "h", "headlineSize"],
  microType: ["text", "u", "v", "style", "rad", "source"],
  routes: ["kind", "id", "paths", "nodes"],
  routePath: ["d", "tone"],
  routeNode: ["path", "t", "tone"],
  motion: ["kind", "frames", "fps"],
  text: {
    swiss: ["role", "id", "text", "x", "y", "w", "size", "align", "hot"],
    loose: ["role", "id", "text", "x", "y", "w", "size", "align", "parts", "items"],
    signal: ["role", "id", "text", "x", "y", "w", "h", "size", "align", "parts", "items"],
    cover: ["role", "id", "text"],
    plate: ["role", "id", "text"],
    luminous: ["role", "id", "text"],
  },
  ellipse: ["cx", "cy", "rx", "ry"],
  shape: ["ops", "like", "mask", "rotate", "fit"],
  fit: ["w", "h", "cx", "cy"],
};
export const ROUTE_TONES = [...TONES, "hot"];
// turn, copier, pulse and signal are self-timed loops, so they take no frames or fps; the others take both.
export const MOTION = { kinds: ["nodes", "resolve", "wipe", "turn", "copier", "pulse", "signal"], frames: [8, 36], fps: [6, 24] };
const SELF_TIMED_MOTION = ["turn", "copier", "pulse", "signal"];
// The cover's solid and turn, each key's range. The yaw stays under 40 degrees so a living/xerox form never goes edge-on.
export const COVER_RANGES = {
  solid: { bevel: [0, 1], depth: [0.2, 1.5], tilt: [0, 1], groove: [2, 30] },
  turn: { yaw: [0, 40], pitch: [0, 20], lean: [-30, 30] },
};
const GROUND_LIST = Object.keys(COVER_GROUNDS).map((g) => `"${g}"`).join(", ");
const STRATA_LIST = Object.keys(COVER_STRATA).map((g) => `"${g}"`).join(", ");
const LOOK_LIST = COVER_LOOKS.map((g) => `"${g}"`).join(", ");
const CROP_LIST = COVER_CROPS.map((g) => `"${g}"`).join(", ");
const FORMAT_LIST = FORMAT_NAMES.map((g) => `"${g}"`).join(", ");
const SOLID_KIND_LIST = COVER_SOLID_KINDS.map((g) => `"${g}"`).join(", ");
const LAYOUT_LIST = COVER_LAYOUTS.map((g) => `"${g}"`).join(", ");
const FINISH_LIST = COVER_FINISHES.map((g) => `"${g}"`).join(", ");
const PLATE_LIST = PLATE_NAMES.map((g) => `"${g}"`).join(", ");

const isStr = (v) => typeof v === "string";
const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const isPlaceholder = (v) => isStr(v) && v.trim().startsWith(PLACEHOLDER);
const inRange = (v, lo, hi) => isNum(v) && v >= lo && v <= hi;

/** Whole-word, case-folded: does `phrase` occur in `text`? Self-contained: render injects its source into the page. */
export function hasWord(text, phrase) {
  const fold = (x) => String(x).toLowerCase().replace(/\s+/g, " ").trim();
  const needle = fold(phrase).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^\\p{L}\\p{N}])${needle}($|[^\\p{L}\\p{N}])`, "u").test(fold(text));
}

const PATH = [
  /[\w.-]*\/[\w./-]*\.[a-z]{1,5}\b/i,
  /(^|[^\w])(src|lib|app|components|pages|api)\//i,
];
const BARE_FILE = /\b[\w-]+\.(tsx?|jsx?|mjs|cjs|py|rb|go|rs|json|ya?ml|sql|prisma|css|html|mdx?|env)\b/gi;
// Product and runtime names that end in .js are not file paths when written bare (a path like src/Next.js still fails).
const JS_BRANDS = new Set([
  "alpine.js", "angular.js", "anime.js", "astro.js", "auth.js", "babylon.js", "backbone.js", "chart.js", "d3.js",
  "day.js", "dexie.js", "electron.js", "ember.js", "ethers.js", "express.js", "fabric.js", "fastify.js", "fuse.js",
  "gatsby.js", "handlebars.js", "highlight.js", "hono.js", "howler.js", "koa.js", "konva.js", "leaflet.js", "lit.js",
  "marked.js", "matter.js", "mermaid.js", "meteor.js", "moment.js", "nest.js", "next.js", "node.js", "nuxt.js",
  "p5.js", "paper.js", "pdf.js", "phaser.js", "pixi.js", "plotly.js", "popper.js", "prism.js", "quill.js", "qwik.js",
  "react.js", "remix.js", "reveal.js", "rough.js", "solid.js", "sortable.js", "strapi.js", "svelte.js", "three.js",
  "tone.js", "two.js", "vega.js", "video.js", "vite.js", "vue.js", "web3.js",
]);
const NUMBER_MARKER = /(^|\s)0[1-9](?=[\s.:)]|$)/;
// The record line and footer print the commit and date from the spec; typed copies go stale.
const TYPED_COMMIT = /\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/i;
const TYPED_DATE = /\b\d{4}-\d{2}-\d{2}\b/;

/** Problems with poster copy the agent wrote: jargon, file paths, AI tells. */
export function textProblems(text, { allow = [] } = {}) {
  const out = [];
  const jargon = isJargon(text);
  if (jargon.length) out.push(`jargon: ${jargon.map((j) => `"${j}"`).join(", ")}`);
  const allowed = new Set(allow.filter(isStr).map((s) => s.trim().toLowerCase()));
  const bareFile = [...text.matchAll(BARE_FILE)].some((m) => {
    const k = m[0].toLowerCase();
    return !JS_BRANDS.has(k) && !allowed.has(k);
  });
  if (PATH.some((re) => re.test(text)) || bareFile) out.push("a file path");
  if (NUMBER_MARKER.test(text)) out.push('a "01/02/03" style marker');
  if (text.includes("·")) out.push("a middle dot");
  if (TYPED_COMMIT.test(text)) out.push("a typed commit; the engine prints the commit, so leave it out");
  if (TYPED_DATE.test(text)) out.push("a typed date; the engine prints the date, so leave it out");
  return out;
}

function unknownKeys(obj, allowed, where, err) {
  for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(`${where}${k}: unknown field`);
}

const toneOk = (t) => (isStr(t) ? TONES.includes(t) : Array.isArray(t) && t.length >= 2 && t.length <= 3 && t.every((x) => TONES.includes(x)));

/** Rules for one shape: exactly one of profile, ellipse, polygon or path, its numbers in range. */
function checkShape(where, s, err) {
  const given = SHAPE_KEYS.filter((k) => s[k] !== undefined);
  if (given.length !== 1) return err(`${where}: give exactly one of ${SHAPE_KEYS.join(", ")} (found ${given.length ? given.join(", ") : "none"})`);
  const [kind] = given;
  const v = s[kind];
  const f = `${where}.${kind}`;
  if (kind === "profile") {
    const [lo, hi] = LIMITS.profile;
    if (!Array.isArray(v) || v.length < lo || v.length > hi) return err(`${f}: ${lo} to ${hi} stops of [y, cx, halfWidth]`);
    v.forEach((stop, i) => {
      if (!Array.isArray(stop) || stop.length !== 3 || !stop.every(isNum)) return err(`${f}[${i}]: must be [y, cx, halfWidth]`);
      const [y, cx, hw] = stop;
      if (!inRange(y, 0, SHEET.height) || !inRange(cx, 0, SHEET.width)) err(`${f}[${i}]: y must be 0 to ${SHEET.height} and cx 0 to ${SHEET.width}`);
      if (!inRange(hw, 0, SHEET.width / 2)) err(`${f}[${i}]: halfWidth must be 0 to ${SHEET.width / 2}`);
      if (i > 0 && Array.isArray(v[i - 1]) && isNum(v[i - 1][0]) && !(y > v[i - 1][0])) err(`${f}[${i}]: y must be greater than the stop before`);
    });
    if (v.every((st) => Array.isArray(st) && st[2] === 0)) err(`${f}: every halfWidth is 0`);
  } else if (kind === "ellipse") {
    if (!isObj(v)) return err(`${f}: must be { cx, cy, rx, ry }`);
    unknownKeys(v, KEYS.ellipse, `${f}.`, err);
    if (!inRange(v.cx, 0, SHEET.width) || !inRange(v.cy, 0, SHEET.height)) err(`${f}: cx must be 0 to ${SHEET.width} and cy 0 to ${SHEET.height}`);
    if (!inRange(v.rx, 1, SHEET.width) || !inRange(v.ry, 1, SHEET.height)) err(`${f}: rx and ry must be 1 to ${SHEET.width}`);
  } else if (kind === "polygon") {
    const [lo, hi] = LIMITS.polygon;
    if (!Array.isArray(v) || v.length < lo || v.length > hi) return err(`${f}: ${lo} to ${hi} points of [x, y]`);
    v.forEach((p, i) => {
      if (!Array.isArray(p) || p.length !== 2 || !p.every(isNum)) return err(`${f}[${i}]: must be [x, y]`);
      if (!inRange(p[0], 0, SHEET.width) || !inRange(p[1], 0, SHEET.height)) err(`${f}[${i}]: must be inside the ${SHEET.width} by ${SHEET.height} sheet`);
    });
  } else {
    if (!isStr(v) || !v.trim()) return err(`${f}: must be an SVG path string`);
    if (v.length > LIMITS.path) return err(`${f}: ${v.length} characters; at most ${LIMITS.path}`);
    const parsed = parsePath(v);
    if (parsed.error) err(`${f}: does not parse: ${parsed.error}`);
  }
}

function checkFill(f, r, err) {
  checkShape(f, r, err);
  if (r.holes !== undefined) {
    if (!Array.isArray(r.holes) || r.holes.length > LIMITS.holes) err(`${f}.holes: a list of at most ${LIMITS.holes} shapes`);
    else
      r.holes.forEach((h, i) => {
        if (!isObj(h)) return err(`${f}.holes[${i}]: must be { profile }, { ellipse }, { polygon } or { path }`);
        unknownKeys(h, SHAPE_KEYS, `${f}.holes[${i}].`, err);
        checkShape(`${f}.holes[${i}]`, h, err);
      });
  }
  const [lo, hi] = LIMITS.words;
  if (!Array.isArray(r.words) || !r.words.every(isStr)) err(`${f}.words: must be a list of words`);
  else if (r.words.some(isPlaceholder)) err(`${f}.words: still the placeholder; write ${lo} to ${hi} nouns in the user's words`);
  else {
    if (r.words.length < lo || r.words.length > hi) err(`${f}.words: ${r.words.length} words; use ${lo} to ${hi}`);
    r.words.forEach((w, i) => {
      if (!w.trim()) err(`${f}.words[${i}]: empty`);
      if (w.length > LIMITS.word) err(`${f}.words[${i}]: "${w}" is ${w.length} characters; at most ${LIMITS.word}`);
    });
  }
  if (!toneOk(r.tone)) err(`${f}.tone: one of ${TONES.join(", ")}, or a list of 2 or 3 of them (top row to bottom row)`);
  if (r.caps !== undefined && typeof r.caps !== "boolean") err(`${f}.caps: true or false`);
  if (r.hot !== undefined && typeof r.hot !== "boolean") err(`${f}.hot: true or false`);
  if (r.band !== undefined && ![1, 2, 3, 4].includes(r.band)) err(`${f}.band: 1 to 4 rows per word`);
  if (r.size !== undefined && ![7, 8, 9, 10, 11, 12].includes(r.size)) err(`${f}.size: 7 to 12`);
}

function checkRoutes(f, r, err) {
  if (!Array.isArray(r.paths) || r.paths.length < 1 || r.paths.length > 6) return err(`${f}.paths: 1 to 6 paths`);
  r.paths.forEach((p, i) => {
    const at = `${f}.paths[${i}]`;
    if (!isObj(p)) return err(`${at}: must be { d, tone }`);
    unknownKeys(p, KEYS.routePath, `${at}.`, err);
    if (!isStr(p.d) || !p.d.trim()) return err(`${at}.d: an SVG path string`);
    const parsed = flattenPath(p.d);
    if (parsed.error) err(`${at}.d: does not parse: ${parsed.error}`);
    if (!ROUTE_TONES.includes(p.tone)) err(`${at}.tone: one of ${ROUTE_TONES.join(", ")}`);
  });
  if (r.nodes !== undefined) {
    if (!Array.isArray(r.nodes) || r.nodes.length > 12) err(`${f}.nodes: a list of at most 12 nodes`);
    else
      r.nodes.forEach((n, i) => {
        const at = `${f}.nodes[${i}]`;
        if (!isObj(n)) return err(`${at}: must be { path, t, tone }`);
        unknownKeys(n, KEYS.routeNode, `${at}.`, err);
        if (!Number.isInteger(n.path) || n.path < 0 || n.path >= r.paths.length) err(`${at}.path: index of a path, 0 to ${r.paths.length - 1}`);
        if (!inRange(n.t, 0, 1)) err(`${at}.t: 0 to 1 along the path`);
        if (!ROUTE_TONES.includes(n.tone)) err(`${at}.tone: one of ${ROUTE_TONES.join(", ")}`);
      });
  }
}

function checkDots(f, r, err) {
  const [lo, hi] = LIMITS.lines;
  if (!Array.isArray(r.lines) || !r.lines.every(isStr)) err(`${f}.lines: must be a list of words`);
  else if (r.lines.some(isPlaceholder)) err(`${f}.lines: still the placeholder; write ${lo} to ${hi} words of at most ${LIMITS.line} letters`);
  else {
    if (r.lines.length < lo || r.lines.length > hi) err(`${f}.lines: ${r.lines.length} lines; use ${lo} to ${hi}`);
    r.lines.forEach((w, i) => {
      if (!/^[A-Za-z ]+$/.test(w) || !w.trim()) err(`${f}.lines[${i}]: "${w}" must be letters A to Z and spaces`);
      if (w.length > LIMITS.line) err(`${f}.lines[${i}]: "${w}" is ${w.length} characters; at most ${LIMITS.line}`);
    });
    if (!Array.isArray(r.tones) || r.tones.length !== r.lines.length || !r.tones.every((t) => DOT_TONES.includes(t))) {
      err(`${f}.tones: one of ${DOT_TONES.join(", ")} per line (${r.lines.length})`);
    }
  }
  if (!inRange(r.x, 0, SHEET.width) || !inRange(r.y, 0, SHEET.height)) err(`${f}: x must be 0 to ${SHEET.width} and y 0 to ${SHEET.height}`);
  if (!Number.isInteger(r.cell) || r.cell < 8 || r.cell > 32) err(`${f}.cell: a whole number of px, 8 to 32`);
}

// What each of a shape op's keys must hold, and how to say so.
const OP_TYPES = {
  point: [(v) => Array.isArray(v) && v.length === 2 && v.every(isNum), "[x, y]"],
  positive: [(v) => isNum(v) && v > 0, "a number above 0"],
  pair: [(v) => Array.isArray(v) && v.length === 2 && v.every((n) => isNum(n) && n > 0), "two numbers above 0"],
  number: [isNum, "a number of degrees, clockwise from twelve o'clock"],
  optional: [(v) => v === undefined || (isNum(v) && v >= 0), "a number, 0 or more"],
  points: [(v) => Array.isArray(v) && v.length >= LIMITS.polygon[0] && v.length <= LIMITS.polygon[1] && v.every((p) => Array.isArray(p) && p.length === 2 && p.every(isNum)), `${LIMITS.polygon[0]} to ${LIMITS.polygon[1]} points of [x, y]`],
  string: [(v) => isStr(v) && !!v.trim() && v.length <= LIMITS.path, `an SVG path of at most ${LIMITS.path} characters`],
};

const SHAPE_FACES = ["lit", "dim", "round"];
const CREASE_LINE = { capsule: "r", arc: "width" };

/** Rules for a drawn silhouette: each op one verb and one kind with its keys, the first an add, and something painted. */
function checkShapeSpec(f, shape, err) {
  if (isPlaceholder(shape)) return err(`${f}: still the placeholder; draw the silhouette as { ops: [...] } (vyo compose --field shape prints the format), or name a ready one as { "like": "<name>" } (vyo shapes lists them)`);
  if (!isObj(shape)) return err(`${f}: must be { ops, rotate, fit }`);
  const before = err.count();
  unknownKeys(shape, KEYS.shape, `${f}.`, err);
  if (shape.rotate !== undefined && !isNum(shape.rotate)) err(`${f}.rotate: a number of degrees, clockwise`);
  if (shape.fit !== undefined) {
    if (!isObj(shape.fit)) err(`${f}.fit: must be { w, h, cx, cy }`);
    else {
      unknownKeys(shape.fit, KEYS.fit, `${f}.fit.`, err);
      for (const [k, side] of [["w", "width"], ["h", "height"]]) {
        if (shape.fit[k] !== undefined && !inRange(shape.fit[k], ...LIMITS.fit)) err(`${f}.fit.${k}: ${LIMITS.fit[0]} to ${LIMITS.fit[1]}, a share of the sheet's ${side} (over 1 bleeds off)`);
      }
      for (const [k, side] of [["cx", "width"], ["cy", "height"]]) {
        if (shape.fit[k] !== undefined && !inRange(shape.fit[k], ...LIMITS.centre)) err(`${f}.fit.${k}: ${LIMITS.centre[0]} to ${LIMITS.centre[1]}, where the centre sits as a share of the sheet's ${side}`);
      }
    }
  }
  if (shape.like !== undefined) {
    if (!SILHOUETTES[shape.like]) return err(`${f}.like: "${shape.like}" is not a ready silhouette; use one of ${SILHOUETTE_NAMES.join(", ")} (vyo shapes describes them), or draw your own as { ops: [...] }`);
    if (shape.ops !== undefined || shape.mask !== undefined) err(`${f}: give like, ops or mask, not two of them; like is the whole silhouette`);
    return;
  }
  if (shape.mask !== undefined) {
    // A traced shape is its image: no ops to paint over it, and no turn (turn the image itself).
    if (shape.ops !== undefined) err(`${f}: give ops or mask, not both; a mask is the whole silhouette`);
    if (shape.rotate !== undefined) err(`${f}.rotate: a traced mask is not turned; turn the image itself`);
    if (err.count() !== before) return;
    let mask;
    try {
      mask = shapeMask(shape);
    } catch (e) {
      return err(`${f}.mask: ${e.message}`);
    }
    if (!mask?.area) err(`${f}.mask: the image has no dark pixels on the sheet; the silhouette is its pixels darker than mid grey`);
    return;
  }
  if (!Array.isArray(shape.ops) || shape.ops.length < 1 || shape.ops.length > LIMITS.ops) return err(`${f}.ops: a list of 1 to ${LIMITS.ops} ops, each { "add", "cut" or "crease": kind, ... }, or a mask: a bundled name or a path to a PNG`);
  const kinds = Object.keys(SHAPE_KINDS).join(", ");
  shape.ops.forEach((op, i) => {
    const o = `${f}.ops[${i}]`;
    if (!isObj(op)) return err(`${o}: must be { "add", "cut" or "crease": kind, ... }`);
    const verbs = ["add", "cut", "crease"].filter((v) => op[v] !== undefined);
    if (verbs.length !== 1) return err(`${o}: give exactly one of add, cut or crease (found ${verbs.length ? verbs.join(", ") : "none"})`);
    const [verb, kind] = opKind(op);
    const keys = SHAPE_KINDS[kind];
    if (!keys) return err(`${o}.${verb}: "${kind}" is not a kind; use ${kinds}`);
    for (const k of Object.keys(op)) if (k !== verb && k !== "rotate" && !(k === "face" && verb === "add") && !(k in keys)) err(`${o}.${k}: a ${kind} takes ${Object.keys(keys).join(", ")}${verb === "add" ? ", rotate and face" : " and rotate"}`);
    for (const [k, type] of Object.entries(keys)) {
      const [ok, what] = OP_TYPES[type];
      // A crease along a capsule or an arc is its centre line, so it needs no thickness.
      if (verb === "crease" && op[k] === undefined && CREASE_LINE[kind] === k) continue;
      if (!ok(op[k])) err(`${o}.${k}: ${op[k] === undefined ? "missing; it " : ""}must be ${what}`);
    }
    if (op.face !== undefined && !SHAPE_FACES.includes(op.face)) err(`${o}.face: one of ${SHAPE_FACES.join(", ")}: a flat facet turned toward the light, away from it, or rounded (the default); only the relief style draws it`);
    if (kind === "path" && OP_TYPES.string[0](op.d) && parsePath(op.d).error) err(`${o}.d: does not parse: ${parsePath(op.d).error}`);
    if (op.rotate !== undefined && !isNum(op.rotate)) err(`${o}.rotate: a number of degrees, clockwise about the op's centre`);
  });
  if (isObj(shape.ops[0]) && shape.ops[0].cut !== undefined && shape.ops[0].add === undefined) err(`${f}.ops[0]: must be an add; a cut on an empty sheet removes nothing`);
  if (isObj(shape.ops[0]) && shape.ops[0].crease !== undefined && shape.ops[0].add === undefined) err(`${f}.ops[0]: must be an add; a crease folds a surface the adds have drawn`);
  if (err.count() === before && !shapeMask(shape)?.area) err(`${f}: the ops paint nothing on the sheet; the cuts remove all of it, or fit.cx and fit.cy move it off`);
}

function checkField(f, r, err, copy, frame) {
  const kind = FIELDS[r.field];
  if (!kind) return err(`${f}.field: "${r.field}" is not a field; use ${Object.keys(FIELDS).join(" or ")}`);
  const isAreaId = (id) => isStr(id) && /^area:[^\r\n]+$/.test(id) && id.slice(5).trim().length > 0;
  if (kind.frames && !kind.frames.includes(frame)) err(`${f}.field: a ${r.field} field draws only in the ${kind.frames.join(" or ")} frame; remove frame or set it to ${kind.frames[0]}`);
  if (kind.options.includes("shape")) {
    if (r.shape === undefined) err(`${f}.shape: missing; draw the silhouette as { ops: [...] } (vyo compose --field shape prints the format)`);
    else checkShapeSpec(`${f}.shape`, r.shape, err);
    if (frame === "cover") {
      for (const k of ["style", "bevel", "echo"]) if (r[k] !== undefined) err(`${f}.${k}: the cover draws its own living relief; remove ${k}${k === "bevel" ? " (solid.bevel sets it)" : ""}`);
      if (isObj(r.shape) && r.shape.fit !== undefined) err(`${f}.shape.fit: the cover sizes the form to its template; remove fit`);
      for (const [k, ranges] of Object.entries(COVER_RANGES)) {
        if (r[k] === undefined) continue;
        if (!isObj(r[k])) {
          err(`${f}.${k}: { ${Object.keys(ranges).join(", ")} }, or leave it out for the default`);
          continue;
        }
        for (const key of Object.keys(r[k])) {
          if (k === "solid" && key === "kind") {
            if (!COVER_SOLID_KINDS.includes(r[k].kind)) err(`${f}.solid.kind: "${r[k].kind}" is not a solid kind; use ${SOLID_KIND_LIST}`);
            continue;
          }
          const range = ranges[key];
          if (!range) err(`${f}.${k}.${key}: unknown field; ${k} takes ${k === "solid" ? `kind, ${Object.keys(ranges).join(", ")}` : Object.keys(ranges).join(", ")}`);
          else if (!inRange(r[k][key], ...range)) err(`${f}.${k}.${key}: ${range[0]} to ${range[1]}`);
        }
      }
    } else {
      for (const k of ["solid", "turn"]) if (r[k] !== undefined) err(`${f}.${k}: only the cover frame turns a solid; set frame to cover or remove ${k}`);
    }
    if (r.style !== undefined && !SHAPE_STYLES[r.style]) err(`${f}.style: "${r.style}" is not a style; use ${Object.keys(SHAPE_STYLES).join(" or ")}, or leave it out`);
    if (r.bevel !== undefined && !inRange(r.bevel, 0, 1)) err(`${f}.bevel: 0 to 1, the share of the shape's depth that is rounded (1 a full dome, 0.2 a flat top with soft edges)`);
    const st = r.strata;
    if (frame === "cover" && isStr(st)) {
      if (!COVER_STRATA[st]) err(`${f}.strata: "${st}" is not a strata; use ${STRATA_LIST}`);
    } else if (st !== undefined && !(isObj(st) && ((st.by === "depth" && Object.keys(st).length === 1) || (st.by === "angle" && isNum(st.angle) && Object.keys(st).length === 2)))) {
      err(`${f}.strata: { "by": "angle", "angle": degrees } (90 stacks the parts top to bottom, 0 left to right) or { "by": "depth" } (shells from the outline in)`);
    }
    if (r.split !== undefined && !(Array.isArray(r.split) && r.split.length >= 1 && r.split.length <= 4 && r.split.every(isAreaId))) {
      err(`${f}.split: a list of 1 to 4 part ids, like ["area:source"], each cut into the folders inside it, or its files when it has none (vyo parts --field shape --split <id> lists the parts it gives)`);
    }
    if (r.echo !== undefined && (!Number.isInteger(r.echo) || r.echo < 0 || r.echo > RINGS.maxEcho)) err(`${f}.echo: a whole number of faded outlines from 0 to ${RINGS.maxEcho}`);
    else if (r.echo && r.style !== "rings") err(`${f}.echo: only the rings style draws echoes; set style to rings or remove echo`);
  }
  for (const k of FIELD_OPTIONS) {
    if (r[k] !== undefined && !kind.options.includes(k)) err(`${f}.${k}: a ${r.field} field has no ${k}; only ${Object.keys(FIELDS).filter((n) => FIELDS[n].options.includes(k)).join(", ")} takes it`);
  }
  if (isPlaceholder(r.accent)) err(`${f}.accent: still the placeholder; write the id of the part the product is about (compose and vyo parts list the ids)`);
  else if (r.accent !== undefined && !isAreaId(r.accent)) err(`${f}.accent: an area id like "area:lib/plan", or a glob of them; vyo parts lists the ids`);
  const plain = (where, v, max, what) => {
    if (!isStr(v) || !v.trim()) return err(`${where}: missing`);
    if (isPlaceholder(v)) return err(`${where}: still the placeholder; write ${what}`);
    if (v.length > max) err(`${where}: ${v.length} characters; at most ${max}`);
    copy.push([where, v]);
  };
  if (r.names !== undefined) {
    if (!isObj(r.names)) err(`${f}.names: a map from part id to plain name`);
    else
      for (const [id, name] of Object.entries(r.names)) {
        if (!isAreaId(id)) err(`${f}.names: "${id}" is not a part id like "area:lib/plan"`);
        plain(`${f}.names["${id}"]`, name, LIMITS.partName, "a plain name for the part");
      }
  }
  if (r.sentence !== undefined) plain(`${f}.sentence`, r.sentence, LIMITS.sentence, "one plain sentence, or remove it");
  if (r.seed !== undefined && !(Number.isInteger(r.seed) && inRange(r.seed, 0, 2147483647))) err(`${f}.seed: a whole number, 0 to 2147483647`);
  if (r.letter !== undefined && kind.options.includes("letter") && !/^[A-Z0-9]$/.test(r.letter)) err(`${f}.letter: one character A to Z or 0 to 9`);
  if (r.symbols !== undefined && kind.options.includes("symbols") && typeof r.symbols !== "boolean") err(`${f}.symbols: true or false`);
  // A cover's picture is its own case, so it needs no fits.
  if (frame !== "cover" || r.fits !== undefined) plain(`${f}.fits`, r.fits, LIMITS.fits, "one sentence on why this field matches the product's story");
  const whole = (k) => {
    const [lo, hi] = LIMITS[k];
    if (r[k] !== undefined && !(Number.isInteger(r[k]) && inRange(r[k], lo, hi))) err(`${f}.${k}: a whole number, ${lo} to ${hi}`);
  };
  whole("every");
  whole("maxParts");
  if (r.minShare !== undefined && !inRange(r.minShare, ...LIMITS.minShare)) err(`${f}.minShare: ${LIMITS.minShare[0]} to ${LIMITS.minShare[1]}, a share of the lines`);
}

function checkPlate(f, r, err, copy) {
  if (!isStr(r.plate) || !PLATE_NAMES.includes(r.plate)) err(`${f}.plate: "${r.plate}" is not a plate; use ${PLATE_LIST}`);
  if (isPlaceholder(r.accent)) err(`${f}.accent: still the placeholder; write the id of the part the product is about (compose and vyo parts list the ids)`);
  else if (r.accent !== undefined && !(isStr(r.accent) && /^area:\S+$/.test(r.accent))) err(`${f}.accent: an area id like "area:lib/plan", or a glob of them; vyo parts lists the ids`);
  const plain = (where, v, max, what) => {
    if (!isStr(v) || !v.trim()) return err(`${where}: missing`);
    if (isPlaceholder(v)) return err(`${where}: still the placeholder; write ${what}`);
    if (v.length > max) err(`${where}: ${v.length} characters; at most ${max}`);
    copy.push([where, v]);
  };
  if (r.names !== undefined) {
    if (!isObj(r.names)) err(`${f}.names: a map from part id to plain name`);
    else
      for (const [id, name] of Object.entries(r.names)) {
        if (!/^area:\S+$/.test(id)) err(`${f}.names: "${id}" is not a part id like "area:lib/plan"`);
        plain(`${f}.names["${id}"]`, name, LIMITS.partName, "a plain name for the part");
      }
  }
  if (r.split !== undefined && !(Array.isArray(r.split) && r.split.length >= 1 && r.split.length <= 4 && r.split.every((id) => isStr(id) && /^area:\S+$/.test(id)))) {
    err(`${f}.split: a list of 1 to 4 part ids, like ["area:source"], each cut into the folders inside it, or its files when it has none`);
  }
  if (r.seed !== undefined && !(Number.isInteger(r.seed) && inRange(r.seed, 0, 2147483647))) err(`${f}.seed: a whole number, 0 to 2147483647`);
  const [lo, hi] = LIMITS.maxParts;
  if (r.maxParts !== undefined && !(Number.isInteger(r.maxParts) && inRange(r.maxParts, lo, hi))) err(`${f}.maxParts: a whole number, ${lo} to ${hi}`);
  if (r.minShare !== undefined && !inRange(r.minShare, ...LIMITS.minShare)) err(`${f}.minShare: ${LIMITS.minShare[0]} to ${LIMITS.minShare[1]}, a share of the lines`);
}

function checkSafeSvg(where, svg, err) {
  if (!isStr(svg) || !svg.trim()) return err(`${where}: missing; write a self-contained <svg viewBox="0 0 840 1190">`);
  if (isPlaceholder(svg)) return err(`${where}: still the placeholder; author a soft-lit <svg viewBox="0 0 840 1190">`);
  const trimmed = svg.trim();
  if (!/^(?:<\?xml[\s\S]*?\?>\s*)?<svg\b/i.test(trimmed) || !/<\/svg>\s*$/i.test(trimmed)) {
    err(`${where}: must be a complete <svg ...>...</svg> string`);
  }
  const bytes = new TextEncoder().encode(svg).length;
  if (bytes > LIMITS.luminousSvgBytes) err(`${where}: ${bytes} bytes; at most ${LIMITS.luminousSvgBytes} bytes (64 KB)`);
  if (/<script\b/i.test(svg)) err(`${where}: <script> tags are not allowed in SVG`);
  if (/\bjavascript:/i.test(svg)) err(`${where}: javascript: URLs are not allowed in SVG`);
  if (/\bon[a-z]+\s*=/i.test(svg)) err(`${where}: inline event handlers are not allowed in SVG`);
  const stripped = svg.replace(/xmlns(?::[a-z0-9_-]+)?\s*=\s*(?:"https?:\/\/www\.w3\.org\/[^"]*"|'https?:\/\/www\.w3\.org\/[^']*')/gi, "");
  if (/https?:\/\//i.test(stripped)) err(`${where}: external http/https URLs are not allowed in SVG`);
}

function checkLuminous(f, r, err, copy, engine) {
  if (isPlaceholder(r.accent)) err(`${f}.accent: still the placeholder; write the id of the part the product is about (compose and vyo parts list the ids)`);
  else if (r.accent !== undefined) {
    const okId = (id) => isStr(id) && /^area:\S+$/.test(id);
    if (isStr(r.accent)) {
      if (!okId(r.accent)) err(`${f}.accent: an area id like "area:lib/plan", or a list of 1 to 4 of them`);
    } else if (Array.isArray(r.accent) && r.accent.length >= 1 && r.accent.length <= 4 && r.accent.every(okId)) {
      // valid array of accent area IDs
    } else {
      err(`${f}.accent: an area id like "area:lib/plan", or a list of 1 to 4 of them`);
    }
  }
  if (r.split !== undefined && !(Array.isArray(r.split) && r.split.length >= 1 && r.split.length <= 4 && r.split.every((id) => isStr(id) && /^area:\S+$/.test(id)))) {
    err(`${f}.split: a list of 1 to 4 part ids, like ["area:source"]`);
  }
  if (r.seed !== undefined && !(Number.isInteger(r.seed) && inRange(r.seed, 0, 2147483647))) err(`${f}.seed: a whole number, 0 to 2147483647`);

  const sub = r.subject;
  if (!isObj(sub)) err(`${f}.subject: missing; must be { concept, svg, refractMaskSvg?, refractStrength?, sanctuary? }`);
  else {
    unknownKeys(sub, KEYS.luminousSubject, `${f}.subject.`, err);
    if (!isStr(sub.concept) || !sub.concept.trim()) err(`${f}.subject.concept: missing`);
    else if (isPlaceholder(sub.concept)) err(`${f}.subject.concept: still the placeholder; write one plain sentence describing the visual metaphor`);
    else if (sub.concept.length > LIMITS.luminousConcept) err(`${f}.subject.concept: ${sub.concept.length} characters; at most ${LIMITS.luminousConcept}`);
    else copy.push([`${f}.subject.concept`, sub.concept]);

    checkSafeSvg(`${f}.subject.svg`, sub.svg, err);
    if (sub.refractMaskSvg !== undefined) checkSafeSvg(`${f}.subject.refractMaskSvg`, sub.refractMaskSvg, err);
    if (sub.refractStrength !== undefined && !inRange(sub.refractStrength, 0, 2)) err(`${f}.subject.refractStrength: 0 to 2`);
    if (sub.sanctuary !== undefined) {
      const s = sub.sanctuary;
      if (!isObj(s)) err(`${f}.subject.sanctuary: must be { x, y, w, h, headlineSize? }`);
      else {
        unknownKeys(s, KEYS.luminousSanctuary, `${f}.subject.sanctuary.`, err);
        if (!inRange(s.x, 0, SHEET.width)) err(`${f}.subject.sanctuary.x: 0 to ${SHEET.width}`);
        if (!inRange(s.y, 0, SHEET.height)) err(`${f}.subject.sanctuary.y: 0 to ${SHEET.height}`);
        if (!inRange(s.w, 120, SHEET.width)) err(`${f}.subject.sanctuary.w: 120 to ${SHEET.width}`);
        if (!inRange(s.h, 80, SHEET.height)) err(`${f}.subject.sanctuary.h: 80 to ${SHEET.height}`);
        if (s.headlineSize !== undefined && !inRange(s.headlineSize, 24, 56)) err(`${f}.subject.sanctuary.headlineSize: 24 to 56`);
      }
    }
  }

  const [mLo, mHi] = LIMITS.microType;
  if (engine !== "core") {
    if (r.microType !== undefined && !(Array.isArray(r.microType) && !r.microType.length)) {
      err(engine === "contour"
        ? `${f}.microType: the animated contour does not print labels; use [], or remove motion for the still, which prints them`
        : `${f}.microType: ${engine} does not print labels. Omit microType, use [], or choose a core style to keep the labels.`);
    }
    return;
  }
  if (!Array.isArray(r.microType)) err(`${f}.microType: a list of ${mLo} to ${mHi} entries { text, u, v, style? }`);
  else if (r.microType.some((m) => isObj(m) && isPlaceholder(m.text))) {
    err(`${f}.microType: still has placeholder entries; write ${mLo} to ${mHi} plain-language phrases anchored at { text, u, v, style }`);
  } else {
    if (r.microType.length < mLo || r.microType.length > mHi) err(`${f}.microType: ${r.microType.length} entries; use ${mLo} to ${mHi}`);
    r.microType.forEach((m, i) => {
      const at = `${f}.microType[${i}]`;
      if (!isObj(m)) return err(`${at}: must be { text, u, v, style? }`);
      unknownKeys(m, KEYS.microType, `${at}.`, err);
      if (!isStr(m.text) || !m.text.trim()) err(`${at}.text: missing`);
      else if (m.text.length > LIMITS.microText) err(`${at}.text: "${m.text}" is ${m.text.length} characters; at most ${LIMITS.microText}`);
      else copy.push([`${at}.text`, m.text]);
      if (m.source !== undefined && (!isStr(m.source) || !m.source.trim())) err(`${at}.source: expected a repo-relative file from the scan`);
      if (!inRange(m.u, 0, 1)) err(`${at}.u: 0 to 1`);
      if (!inRange(m.v, 0, 1)) err(`${at}.v: 0 to 1`);
      if (m.style !== undefined && !MICRO_STYLES.includes(m.style)) err(`${at}.style: "${m.style}" is not a microType style; use ${MICRO_STYLES.join(", ")}`);
      if (m.rad !== undefined && !inRange(m.rad, 0.02, 0.35)) err(`${at}.rad: 0.02 to 0.35`);
    });
  }
}

const sentences = (text) => text.split(/[.!?]+(?:\s+|$)/).filter((x) => x.trim()).length;

function checkText(f, t, err, copy, frame, placed) {
  const roles = FRAME_ROLES[frame];
  const role = roles[t.role];
  if (!role) return err(`${f}.role: "${t.role}" is not a role in the ${frame} frame; use ${Object.keys(roles).join(", ")}`);
  if (t.role === "mark") {
    if (t.text !== undefined) err(`${f}.text: a mark is a block of colour; leave text out`);
    if (!inRange(t.h, 4, SHEET.height)) err(`${f}.h: 4 to ${SHEET.height}`);
  } else if (role.prints) {
    if (t.text !== undefined) err(`${f}.text: the ${t.role} prints ${role.prints === "name" ? "product.name" : "the spec's headline"}; leave text out`);
  } else if (t.role === "list") {
    if ((t.parts === true) === (t.items !== undefined)) err(`${f}: a list takes parts: true (the field's parts) or items, not both or neither`);
    if (t.parts !== undefined && t.parts !== true) err(`${f}.parts: true, or leave it out`);
    if (t.items !== undefined) {
      if (!Array.isArray(t.items) || t.items.length < 1 || t.items.length > LIST.items || !t.items.every(isStr)) err(`${f}.items: 1 to ${LIST.items} plain names`);
      else
        t.items.forEach((w, i) => {
          if (isPlaceholder(w)) return err(`${f}.items[${i}]: still the placeholder; write it`);
          if (!w.trim() || w.length > LIST.item) return err(`${f}.items[${i}]: 1 to ${LIST.item} characters`);
          copy.push([`${f}.items[${i}]`, w]);
        });
    }
    if (t.text !== undefined) err(`${f}.text: a list prints its parts or items; leave text out`);
  } else if (t.role === "rule") {
    if (!isStr(t.text) || [...t.text].length !== 1 || !t.text.trim()) err(`${f}.text: one character, repeated across w`);
  } else {
    if (!isStr(t.text) || !t.text.trim()) err(`${f}.text: missing`);
    else if (isPlaceholder(t.text)) err(`${f}.text: still the placeholder; write ${t.text.trim().slice(1).trim() || "it"}`);
    else {
      if (t.text.length > role.max) err(`${f}.text: ${t.text.length} characters; at most ${role.max}`);
      if (role.sentences && sentences(t.text) > role.sentences) err(`${f}.text: ${sentences(t.text)} sentences; at most ${role.sentences}`);
      if (t.text.replace(/^\*\*[^*]+\*\*/, "").includes("**")) err(`${f}.text: **bold** is allowed only at the start`);
      copy.push([`${f}.text`, t.text.replace(/\*\*/g, "")]);
    }
  }
  if (frame === "cover" || frame === "plate" || frame === "luminous") return;
  if (t.hot !== undefined && (t.role !== "label" || typeof t.hot !== "boolean")) err(`${f}.hot: only a label can be hot`);
  // Around a drawn shape the engine places a block that leaves out x and y; w, if given, is the widest it may be.
  const auto = placed && t.x === undefined && t.y === undefined;
  if (placed && (t.x === undefined) !== (t.y === undefined)) err(`${f}: give x and y together, or leave both out and the engine places the block`);
  else if (!auto && (!inRange(t.x, 0, SHEET.width) || !inRange(t.y, 0, SHEET.height))) err(`${f}: x must be 0 to ${SHEET.width} and y 0 to ${SHEET.height}`);
  if (!(placed && t.w === undefined) && !inRange(t.w, 16, SHEET.width)) err(`${f}.w: 16 to ${SHEET.width}`);
  const [, lo, hi] = sizeRange({ frame }, t);
  if (t.size !== undefined && !inRange(t.size, lo, hi)) err(`${f}.size: ${lo} to ${hi}`);
  if (t.align !== undefined && !["left", "right", "center"].includes(t.align)) err(`${f}.align: left, right or center`);
}

function checkFigure(fig, err, copy, frame, engine) {
  if (!isObj(fig)) return err("figure: must be { fits, regions, texts }");
  unknownKeys(fig, KEYS.figure, "figure.", err);
  if (frame === "plate" || frame === "luminous") {
    if (fig.fits !== undefined) err(`figure.fits: a ${frame} has no fits; remove it`);
  } else if (hasField(fig)) {
    if (fig.fits !== undefined) err("figure.fits: a field poster says why it fits on its field region; move it to the field's fits");
  } else if (!isStr(fig.fits) || !fig.fits.trim()) err("figure.fits: missing");
  else if (isPlaceholder(fig.fits)) err("figure.fits: still the placeholder; say what the picture is and why it acts out the main moment");
  else if (fig.fits.length > LIMITS.fits) err(`figure.fits: ${fig.fits.length} characters; at most ${LIMITS.fits}`);

  const ids = new Set();
  const idOk = (f, id) => {
    if (!isStr(id) || !/^[a-z][a-z0-9-]{0,23}$/.test(id)) return err(`${f}.id: lowercase letters, digits and dashes, at most 24`);
    if (RESERVED.includes(id)) return err(`${f}.id: "${id}" is a footer block; pick another`);
    if (ids.has(id)) err(`${f}.id: "${id}" is used twice`);
    ids.add(id);
  };

  if (!Array.isArray(fig.regions) || fig.regions.length < 1 || fig.regions.length > LIMITS.regions) err(`figure.regions: 1 to ${LIMITS.regions} regions`);
  else
    fig.regions.forEach((r, i) => {
      const f = `figure.regions[${i}]`;
      if (!isObj(r)) return err(`${f}: must be a region`);
      if (!["fill", "dots", "field", "routes", "plate", "luminous"].includes(r.kind)) return err(`${f}.kind: "${r.kind}" is not a region kind; use field, fill, dots, routes, plate or luminous`);
      unknownKeys(r, KEYS[r.kind], `${f}.`, err);
      idOk(f, r.id);
      if (r.kind === "fill") checkFill(f, r, err);
      else if (r.kind === "dots") checkDots(f, r, err);
      else if (r.kind === "routes") checkRoutes(f, r, err);
      else if (r.kind === "plate") {
        if (frame !== "plate") err(`${f}.kind: a plate region draws only in the plate frame; set frame to plate`);
        checkPlate(f, r, err, copy);
      } else if (r.kind === "luminous") {
        if (frame !== "luminous") err(`${f}.kind: a luminous region draws only in the luminous frame; set frame to luminous`);
        checkLuminous(f, r, err, copy, engine);
      } else checkField(f, r, err, copy, frame);
      for (const [k, list] of [["words", r.words], ["lines", r.lines]]) if (Array.isArray(list) && !list.some(isPlaceholder)) list.forEach((w, j) => isStr(w) && copy.push([`${f}.${k}[${j}]`, w]));
    });

  if (Array.isArray(fig.regions) && fig.regions.filter((r) => isObj(r) && r.kind === "field").length > LIMITS.fields) err(`figure.regions: at most ${LIMITS.fields} field region`);
  if (frame === "loose" && Array.isArray(fig.regions) && !hasField(fig)) err("figure.regions: the loose frame draws a field; add a field region, or set frame to swiss for fill and dots figures");
  if (frame === "cover" && Array.isArray(fig.regions) && !(fig.regions.length === 1 && isObj(fig.regions[0]) && fig.regions[0].kind === "field" && fig.regions[0].field === "shape")) {
    err('figure.regions: the cover draws exactly one region, { "kind": "field", "field": "shape", ... }; vyo compose --frame cover writes it');
  }
  if (frame === "plate" && Array.isArray(fig.regions) && !(fig.regions.length === 1 && isObj(fig.regions[0]) && fig.regions[0].kind === "plate")) {
    err('figure.regions: a plate draws exactly one region, { "kind": "plate", "plate": "topo" | "blueprint", ... }; vyo compose --frame plate writes it');
  }
  if (frame === "luminous" && Array.isArray(fig.regions) && !(fig.regions.length === 1 && isObj(fig.regions[0]) && fig.regions[0].kind === "luminous")) {
    err('figure.regions: a luminous poster draws exactly one region, { "kind": "luminous", ... }; vyo compose --frame luminous writes it');
  }
  if (frame === "signal" && Array.isArray(fig.regions) && !hasField(fig) && !fig.regions.some((r) => isObj(r) && r.kind === "fill")) {
    err("figure.regions: the signal frame draws a field or a fill; add one, or set frame to swiss");
  }

  const serifCaption = frame === "luminous" && engine !== "core";
  const minTexts = serifCaption ? 0 : 1;
  if (!Array.isArray(fig.texts) || fig.texts.length < minTexts || fig.texts.length > LIMITS.texts) return err(`figure.texts: ${minTexts} to ${LIMITS.texts} texts`);
  const placed = RECORD_FRAMES.includes(frame) && Array.isArray(fig.regions) && fig.regions.some((r) => isObj(r) && r.kind === "field" && r.field === "shape");
  fig.texts.forEach((t, i) => {
    const f = `figure.texts[${i}]`;
    if (!isObj(t)) return err(`${f}: must be a text`);
    if (frame === "cover" || frame === "plate" || frame === "luminous") {
      for (const k of Object.keys(t)) if (!KEYS.text[frame].includes(k)) err(`${f}.${k}: the ${frame} places every block itself; remove ${k}`);
    } else unknownKeys(t, KEYS.text[frame], `${f}.`, err);
    idOk(f, t.id);
    // A highlighter mark lies over type at a spot the agent picks, so it always has x and y.
    checkText(f, t, err, copy, frame, placed && t.role !== "mark");
  });
  for (const [role, { count: [lo, hi] }] of Object.entries(FRAME_ROLES[frame])) {
    const minRole = serifCaption && role === "legend" ? 0 : lo;
    const n = fig.texts.filter((t) => isObj(t) && t.role === role).length;
    if (n < minRole || n > hi) err(`figure.texts: ${n} ${role}s; use ${minRole === hi ? `exactly ${minRole}` : `${minRole} to ${hi}`}`);
  }
}

function checkLuminousMotion(spec, err) {
  const { style, motion: m } = spec;
  if (!LUMINOUS_MOTION[style]) return err("motion: only collage and contour move; remove motion for a still, or set style to one of them");
  if (!isObj(m)) return err(`motion: use ${motionText(style)}`);
  if (style === "contour" && m.effect !== undefined) err("motion.effect: contour has one motion; remove effect");
  unknownKeys(m, ["kind", "effect", "seconds"], "motion.", err);
  if (m.kind !== style) err(`motion.kind: use ${style}, the same as style`);
  if (style === "collage" && !["flight", "dissolve", "join", "trace"].includes(m.effect)) err("motion.effect: use flight, dissolve, join or trace");
  if (!Number.isInteger(m.seconds) || !inRange(m.seconds, 4, 12)) err("motion.seconds: a whole number from 4 to 12");
  if (style === "contour" && spec.theme === "alabaster") err("theme: the animated contour is drawn on black; use obsidian, or remove motion for the light still");
  const subject = spec.figure?.regions?.[0]?.subject;
  if (subject?.sanctuary || subject?.refractMaskSvg || subject?.refractStrength !== undefined) {
    err(`motion: an animated ${style} has a fixed caption; remove sanctuary, refractMaskSvg and refractStrength`);
  }
}

/** Does the figure have a field region? */
export const hasField = (fig) => Array.isArray(fig?.regions) && fig.regions.some((r) => isObj(r) && r.kind === "field");

/** Every word the hot word may come from: fill words, dots lines and hot labels. */
function hotPool(fig) {
  const regions = Array.isArray(fig?.regions) ? fig.regions.filter(isObj) : [];
  const texts = Array.isArray(fig?.texts) ? fig.texts.filter(isObj) : [];
  return {
    words: [...regions.flatMap((r) => [...(Array.isArray(r.words) ? r.words : []), ...(Array.isArray(r.lines) ? r.lines : [])]), ...texts.filter((t) => t.hot).map((t) => t.text)].filter(isStr),
    hotRegion: regions.some((r) => r.kind === "fill" && r.hot === true),
  };
}

/**
 * Every rule a spec must pass before render. Returns error strings, each naming its field.
 * @param {unknown} spec
 * @returns {string[]}
 */
export function validateSpec(spec) {
  const errors = [];
  const err = (m) => errors.push(m);
  err.count = () => errors.length;
  if (!isObj(spec)) return ["spec: must be a JSON object"];
  if (spec.frame !== "tiles") unknownKeys(spec, KEYS.spec, "", err);

  if (spec.version !== 3) err("version: must be 3");
  if (spec.frame !== undefined && !FRAMES.includes(spec.frame)) err(`frame: "${spec.frame}" is not a frame; use ${FRAMES.join(" or ")}`);
  const frame = FRAMES.includes(spec.frame) ? spec.frame : "loose";
  if (!isStr(spec.facts) || !/^[0-9a-f]{12}$/.test(spec.facts)) err("facts: must be the 12-character hash from facts.json");

  const p = spec.product;
  if (!isObj(p)) err("product: missing");
  else {
    unknownKeys(p, KEYS.product, "product.", err);
    if (isPlaceholder(p.name)) err("product.name: still the placeholder; write the name customers see, as the product's docs write it");
    else if (!isStr(p.name) || !p.name.trim()) err("product.name: missing");
    else if (p.name.length > LIMITS.name) err(`product.name: ${p.name.length} characters; at most ${LIMITS.name}`);
    if (!isStr(p.repo) || !p.repo || p.repo.includes("/")) err("product.repo: must be the folder name of the project");
    if (p.commit !== undefined && !(isStr(p.commit) && /^[0-9a-f]{4,40}$/.test(p.commit))) err("product.commit: must be a short commit hash");
    if (!isStr(p.date) || !/^\d{4}-\d{2}-\d{2}$/.test(p.date)) err("product.date: must be YYYY-MM-DD");
  }

  if (frame === "tiles") {
    checkTiles(spec, err, { placeholder: PLACEHOLDER, problems: (text) => textProblems(text, { allow: isStr(p?.name) ? [p.name] : [] }) });
    return errors;
  }

  if (frame === "cover") {
    for (const k of ["style", "palette"]) if (spec[k] !== undefined) err(`${k}: only the luminous frame takes top-level ${k}; remove ${k}`);
    if (spec.theme !== undefined) err(`theme: the cover takes a ground instead; remove theme and set ground to ${GROUND_LIST}`);
    if (spec.accent !== undefined) err("accent: the cover's accent comes from its ground; remove accent");
    if (!isStr(spec.ground) || !COVER_GROUNDS[spec.ground]) {
      const free = isStr(spec.ground) && /^#|rgb|hsl/i.test(spec.ground);
      err(`ground: ${spec.ground === undefined ? "missing" : `"${spec.ground}" is not a ground${free ? "; a free colour is not offered" : ""}`}; use ${GROUND_LIST}`);
    }
    if (spec.series !== undefined && !(isStr(spec.series) && /^\d{1,2}\/\d{1,2}$/.test(spec.series))) err('series: the cover\'s place in a series, like "02/04", or leave it out');
    if (spec.look !== undefined && !COVER_LOOKS.includes(spec.look)) err(`look: "${spec.look}" is not a cover look; use ${LOOK_LIST}`);
    if (spec.crop !== undefined && !COVER_CROPS.includes(spec.crop)) err(`crop: "${spec.crop}" is not a cover crop; use ${CROP_LIST}`);
    if (spec.format !== undefined && !FORMAT_NAMES.includes(spec.format)) err(`format: "${spec.format}" is not a format; use ${FORMAT_LIST}`);
    if (spec.layout !== undefined && !COVER_LAYOUTS.includes(spec.layout)) err(`layout: "${spec.layout}" is not a layout; use ${LAYOUT_LIST}`);
    if (spec.finish !== undefined && !COVER_FINISHES.includes(spec.finish)) err(`finish: "${spec.finish}" is not a cover finish; use ${FINISH_LIST}`);
  } else if (frame === "plate") {
    for (const k of ["style", "palette"]) if (spec[k] !== undefined) err(`${k}: only the luminous frame takes top-level ${k}; remove ${k}`);
    if (spec.theme !== undefined) err(`theme: a plate takes a ground instead; remove theme and set ground to ${GROUND_LIST}`);
    if (spec.accent !== undefined) err("accent: a plate's accent comes from its ground; remove accent");
    if (spec.hot !== undefined) err("hot: a plate sets its accent part in the ground's colour and draws no hot word; remove hot");
    for (const k of ["look", "crop", "finish"]) if (spec[k] !== undefined) err(`${k}: only the cover frame takes ${k}; remove ${k}`);
    if (!isStr(spec.ground) || !COVER_GROUNDS[spec.ground]) {
      const free = isStr(spec.ground) && /^#|rgb|hsl/i.test(spec.ground);
      err(`ground: ${spec.ground === undefined ? "missing" : `"${spec.ground}" is not a ground${free ? "; a free colour is not offered" : ""}`}; use ${GROUND_LIST}`);
    }
    if (spec.series !== undefined && !(isStr(spec.series) && /^\d{1,2}\/\d{1,2}$/.test(spec.series))) err('series: the plate\'s place in a series, like "02/04", or leave it out');
    if (spec.layout !== undefined && !COVER_LAYOUTS.includes(spec.layout)) err(`layout: "${spec.layout}" is not a layout; use ${LAYOUT_LIST}`);
    if (spec.format !== undefined && !FORMAT_NAMES.includes(spec.format)) err(`format: "${spec.format}" is not a format; use ${FORMAT_LIST}`);
  } else if (frame === "luminous") {
    for (const k of ["ground", "series", "look", "crop", "format", "layout", "finish"]) if (spec[k] !== undefined) err(`${k}: the luminous frame does not take ${k}; remove ${k}`);
    if (spec.accent !== undefined) err("accent: set accent on the luminous region instead of top-level hex; remove accent");
    if (spec.hot !== undefined) err("hot: a luminous poster highlights its accent through the soft-lit subject and draws no hot word; remove hot");
    if (spec.style !== undefined && !LUMINOUS_STYLES.includes(spec.style)) err(`style: "${spec.style}" is not a luminous style; use ${LUMINOUS_STYLES.join(", ")}`);
    if (spec.palette !== undefined && !LUMINOUS_PALETTES.includes(spec.palette)) err(`palette: "${spec.palette}" is not a luminous palette; use ${LUMINOUS_PALETTES.join(", ")}`);
    else if (spec.palette !== undefined) {
      const problem = paletteError(spec);
      if (problem) err(`palette: ${problem}`);
    }
    if (spec.theme !== undefined && !LUMINOUS_THEMES.includes(spec.theme)) err(`theme: "${spec.theme}" is not a luminous theme; use ${LUMINOUS_THEMES.join(" or ")}`);
    else if (spec.theme === undefined && spec.style === undefined) err(`theme: "${spec.theme}" is not a luminous theme; use ${LUMINOUS_THEMES.join(" or ")}`);
  } else {
    for (const k of ["ground", "series", "look", "crop", "format", "layout", "finish"]) if (spec[k] !== undefined) err(`${k}: only the cover or plate frame takes ${k}; remove ${k}`);
    for (const k of ["style", "palette"]) if (spec[k] !== undefined) err(`${k}: only the luminous frame takes top-level ${k}; remove ${k}`);
    if (!THEMES.includes(spec.theme)) err(`theme: "${spec.theme}" is not a theme; use light or dark`);
  }
  if (frame !== "cover" && frame !== "plate" && frame !== "luminous" && spec.accent !== undefined && !(isStr(spec.accent) && /^#[0-9a-f]{6}$/i.test(spec.accent))) err("accent: a hex colour like #9284FF");

  const copy = [];
  const field = (name, v, max) => {
    if (!isStr(v) || !v.trim()) return err(`${name}: missing`);
    if (isPlaceholder(v)) return err(`${name}: still the placeholder; write it`);
    if (v.length > max) err(`${name}: ${v.length} characters; at most ${max}`);
    copy.push([name, v]);
  };
  field("headline", spec.headline, LIMITS.headline);
  const before = errors.length;
  checkFigure(spec.figure, err, copy, frame, luminousEngine(spec));
  const figureOk = errors.length === before;

  // A field's part names come from facts.json, so its hot word, if any, is checked on the page. A plate or luminous takes none.
  const withField = hasField(spec.figure) || frame === "plate" || frame === "luminous";
  if (frame !== "plate" && frame !== "luminous" && (spec.hot !== undefined || !withField)) {
    if (!isStr(spec.hot) || !spec.hot.trim()) err("hot: missing");
    else if (isPlaceholder(spec.hot)) err("hot: still the placeholder; write it");
    else if (spec.hot.length > LIMITS.hot || spec.hot.trim().split(/\s+/).length > 2) err(`hot: one word or a two-word phrase, at most ${LIMITS.hot} characters`);
    else if (figureOk && !withField) {
      const pool = hotPool(spec.figure);
      if (!pool.hotRegion && !pool.words.some((w) => hasWord(w, spec.hot))) err(`hot: "${spec.hot}" must be in a fill region's words, a dots line or a hot label, or a region must be hot`);
    }
  }

  if (frame === "cover" || frame === "plate" || frame === "luminous") {
    for (const k of ["notes", "notBuilt", "record"]) if (spec[k] !== undefined) err(`${k}: the ${frame}'s template has no ${k}; remove it`);
  } else if (RECORD_FRAMES.includes(frame)) {
    for (const k of ["notes", "notBuilt"]) if (spec[k] !== undefined) err(`${k}: the ${frame} frame has no footer; write paragraphs in figure.texts, or set frame to swiss`);
    if (spec.record !== undefined && !["bottom", "left"].includes(spec.record)) err('record: "bottom" or "left", or leave it out and the engine picks');
  } else {
    if (spec.record !== undefined) err("record: only the loose and signal frames have a record line; the swiss footer prints provenance");
    if (!Array.isArray(spec.notes)) err("notes: must be a list");
    else {
      if (spec.notes.length < 2 || spec.notes.length > 3) err(`notes: ${spec.notes.length} notes; use 2 or 3`);
      spec.notes.forEach((n, i) => {
        if (!isObj(n)) return err(`notes[${i}]: must be { title, text }`);
        unknownKeys(n, KEYS.note, `notes[${i}].`, err);
        field(`notes[${i}].title`, n.title, LIMITS.noteTitle);
        field(`notes[${i}].text`, n.text, LIMITS.noteText);
      });
    }
    if (!Array.isArray(spec.notBuilt)) err("notBuilt: must be a list (use [] for none)");
    else {
      if (spec.notBuilt.length > LIMITS.notBuilt) err(`notBuilt: ${spec.notBuilt.length} items; at most ${LIMITS.notBuilt}`);
      spec.notBuilt.forEach((x, i) => field(`notBuilt[${i}]`, x, LIMITS.notBuiltItem));
    }
  }
  if (spec.audience !== undefined) field("audience", spec.audience, LIMITS.audience);

  if (spec.motion !== undefined) {
    if (frame === "luminous") checkLuminousMotion(spec, err);
    else if (!isObj(spec.motion)) err("motion: must be { kind, frames, fps }");
    else {
      unknownKeys(spec.motion, KEYS.motion, "motion.", err);
      const kinds = frame === "cover" ? ["turn", "copier"] : frame === "plate" ? ["pulse", "signal"] : MOTION.kinds.filter((k) => !SELF_TIMED_MOTION.includes(k));
      if (!kinds.includes(spec.motion.kind)) err(`motion.kind: "${spec.motion.kind}" is not a motion; use ${kinds.join(" or ")}`);
    }
  }
  if (frame !== "luminous" && isObj(spec.motion) && SELF_TIMED_MOTION.includes(spec.motion.kind)) {
    for (const k of ["frames", "fps"]) if (spec.motion[k] !== undefined) err(`motion.${k}: a ${spec.motion.kind} loop sets its own length and rate; remove ${k}`);
  } else if (frame !== "luminous" && spec.motion !== undefined) {
    if (isObj(spec.motion)) {
      const [flo, fhi] = MOTION.frames;
      if (!Number.isInteger(spec.motion.frames) || !inRange(spec.motion.frames, flo, fhi)) err(`motion.frames: a whole number, ${flo} to ${fhi}`);
      const [plo, phi] = MOTION.fps;
      if (!Number.isInteger(spec.motion.fps) || !inRange(spec.motion.fps, plo, phi)) err(`motion.fps: a whole number, ${plo} to ${phi}`);
    }
  }

  const allow = isStr(p?.name) ? [p.name] : [];
  for (const [name, text] of copy) for (const problem of textProblems(text, { allow })) err(`${name}: ${problem} in "${text}"`);
  return errors;
}

/** A region's geometry alone, as a string, for comparing a figure against the presets. */
export function geometryKey(r) {
  const pick = r.kind === "dots" ? ["x", "y", "cell"] : [...SHAPE_KEYS, "holes"];
  return JSON.stringify(pick.map((k) => r[k] ?? null));
}

const hold = (prompt) => `${PLACEHOLDER} ${prompt}`;

/**
 * The figure `compose` writes by default: one field region and the three usual texts, placed where the field
 * leaves room. Every part gets a placeholder in `names`.
 * @param {keyof typeof FIELDS} field
 * @param {number} floor
 * @param {{ accent?: string, parts: { id: string, name: string }[] }} o
 */
function fieldFigure(field, floor, { accent, parts, seed, letter }) {
  const at = FIELDS[field].texts(floor);
  return {
    regions: [fieldRegion(field, { accent, parts, seed, letter })],
    texts: [
      { role: "masthead", id: "masthead", x: 50, y: 36, w: 490 },
      { role: "headline", id: "headline", ...at.headline },
      { role: "aside", id: "aside", ...at.aside, text: hold(`one or two sentences on what the field shows, at most ${FRAME_ROLES.swiss.aside.max} characters`) },
    ],
  };
}

const quoted = (words) => words.map((w) => `"${w}"`).join(" or ");

/** The field region a scaffold starts from, in either frame. */
function fieldRegion(field, { accent, parts, seed, letter }) {
  return {
    kind: "field",
    id: field,
    field,
    fits: hold(`one sentence on why a ${field} matches the product's story, with ${quoted(FIELDS[field].fits)}, at most ${LIMITS.fits} characters`),
    ...(accent ? { accent } : {}),
    ...(seed !== undefined ? { seed } : {}),
    ...(letter ? { letter } : {}),
    ...(parts.length ? { names: Object.fromEntries(parts.map((p) => [p.id, hold(`a plain name for "${p.name}", at most ${LIMITS.partName} characters`)])) } : {}),
    ...(FIELDS[field].options.includes("shape") ? { shape: hold("the silhouette as { ops: [...] }, in the format vyo compose --field shape prints") } : {}),
    ...(FIELDS[field].options.includes("sentence") ? { sentence: hold(`a sentence woven in every ${WAVE.every}th row, at most ${LIMITS.sentence} characters, or remove it`) } : {}),
  };
}

// A shape's legend by style: what one part is drawn as, and the measure in the words the legend check wants.
const SHAPE_LEGEND = {
  rings: { unit: "ring", measure: "its area as big as its share of the code" },
  symbols: { unit: "band of marks", measure: "as big as its share of the code" },
  relief: { unit: "layer", measure: "as big as its code" },
};

/**
 * The loose figure `compose` writes: the field, and the label, headline, legend, paragraph and parts list in
 * the corners the field leaves empty (`places`, from lib/frame.mjs). The legend's placeholder spells out its rule.
 * @param {{ accent?: string, accentNames: string[], parts: { id: string, name: string }[], places: Record<string, object> }} o
 */
function looseFigure(field, { accent, split, style, accentNames, parts, places, seed, letter }) {
  const name = accentNames.length ? quoted(accentNames) : "the accent part by the plain name you give it in names";
  const measure = FIELDS[field].measure.map(quoted).join(", and ");
  const look = field === "shape" && SHAPE_LEGEND[style ?? DEFAULT_STYLE];
  const legend = look
    ? `at most 2 sentences and ${FRAME_ROLES.loose.legend.max} characters, like "Every ${look.unit} is a part of <product>, ${look.measure}. The orange ${look.unit} is <the accent's plain name>."`
    : `what the picture encodes, at most 2 sentences and ${FRAME_ROLES.loose.legend.max} characters: name ${name} and the measure (${measure})`;
  return {
    regions: [{ ...fieldRegion(field, { accent, parts, seed, letter }), ...(split ? { split } : {}), ...(style ? { style } : {}) }],
    texts: [
      { role: "label", id: "label", ...places.label },
      { role: "headline", id: "headline", ...places.headline },
      { role: "legend", id: "legend", ...places.legend, text: hold(legend) },
      ...(places.paragraph ? [{ role: "paragraph", id: "paragraph", ...places.paragraph, text: hold(`what the product does for its user, at most 2 sentences and ${FRAME_ROLES.loose.paragraph.max} characters, or remove the block`) }] : []),
      ...(places.list ? [{ role: "list", id: "list", ...places.list, parts: true }] : []),
    ],
  };
}

/** A preset's figure with every word replaced by a placeholder and its geometry kept. */
function blankFigure(fig) {
  return {
    ...fig,
    fits: hold(`what the picture is and why it acts out the main moment, at most ${LIMITS.fits} characters`),
    regions: fig.regions.map((r) =>
      r.kind === "fill"
        ? { ...r, words: [hold(`${r.words.length} nouns in the user's words, like ${r.words.slice(0, 2).map((w) => `"${w}"`).join(", ")}`)] }
        : { ...r, lines: [hold(`${r.lines.length} words of at most ${LIMITS.line} letters, top to bottom`)] },
    ),
    texts: fig.texts.map((t) => (t.text === undefined ? t : { ...t, text: hold(`at most ${FRAME_ROLES.swiss[t.role].max} characters, like "${t.text}"`) })),
  };
}

/**
 * The spec `compose` writes: everything known filled in, every word the agent must write a placeholder.
 * Without a preset, the figure is a field: in the loose frame its texts sit in `places`, in the swiss frame
 * where the field's registry entry puts them, above a footer of notes.
 * @param {{ hash: string, repo: { name: string } }} facts
 * @param {{ frame?: "loose" | "swiss", theme: "light" | "dark", commit?: string, date: string, floor: number, preset?: Spec,
 *           field?: keyof typeof FIELDS, accent?: string, split?: string[], style?: string, accentNames?: string[], parts?: { id: string, name: string }[],
 *           places?: Record<string, object> }} o
 * @returns {Spec}
 */
export function scaffoldSpec(facts, { preset, frame = preset?.frame ?? "loose", theme, commit, date, floor, field, accent, split, style, accentNames = [], parts = [], places, seed, letter }) {
  if (!preset && !field) throw new Error("scaffoldSpec needs a field");
  const loose = RECORD_FRAMES.includes(frame);
  const notes = preset ? preset.notes.length : 3;
  return {
    version: 3,
    frame,
    facts: facts.hash,
    product: { name: facts.repo.name, repo: facts.repo.name, ...(commit ? { commit } : {}), date },
    theme,
    ...(preset?.accent ? { accent: preset.accent } : {}),
    headline: hold(`one plain sentence about the outcome, at most ${LIMITS.headline} characters`),
    ...(preset ? { hot: hold("the one word set in the accent colour: a word of a fill region, a dots line or a hot label") } : {}),
    figure: preset ? blankFigure(preset.figure) : loose ? looseFigure(field, { accent, split, style, accentNames, parts, places, seed, letter }) : fieldFigure(field, floor, { accent, parts, seed, letter }),
    ...(loose
      ? {}
      : {
          notes: Array.from({ length: notes }, () => ({ title: hold(`at most ${LIMITS.noteTitle} characters`), text: hold(`at most ${LIMITS.noteText} characters`) })),
          notBuilt: [],
        }),
  };
}

/**
 * The spec `compose --frame cover` writes: the template's words, the names, the accent and the shape left to write,
 * and everything else a working default: the navy ground, the outline strata and the turn.
 * @param {{ hash: string, repo: { name: string } }} facts
 * @param {{ commit?: string, date: string, accent?: string, split?: string[], parts: { id: string, name: string }[] }} o
 */
export function coverScaffold(facts, { commit, date, accent, split, parts, strata = "outline", like, ground = "navy", look, format, crop, layout, finish }) {
  const region = { shape: like ? { like } : undefined, strata };
  return {
    version: 3,
    frame: "cover",
    facts: facts.hash,
    product: { name: hold("the name customers see, as the product's docs write it"), repo: facts.repo.name, ...(commit ? { commit } : {}), date },
    ground,
    ...(look && look !== "living" ? { look } : {}),
    ...(format && format !== "poster" ? { format } : {}),
    ...(crop && crop !== "center" ? { crop } : {}),
    ...(layout && layout !== "classic" ? { layout } : {}),
    ...(finish && finish !== "type" ? { finish } : {}),
    headline: hold(`one plain sentence about what the product does for a person, at most ${LIMITS.headline} characters`),
    figure: {
      regions: [
        {
          kind: "field",
          id: "shape",
          field: "shape",
          accent: accent ?? hold("the id of the part the product is about, from the list compose printed"),
          ...(split ? { split } : {}),
          names: Object.fromEntries(parts.map((p) => [p.id, hold(`a plain name for "${p.name}", at most ${LIMITS.partName} characters`)])),
          shape: like ? { like } : hold(`{ "like": "<name>" }, one of ${SILHOUETTE_NAMES.join(", ")}`),
          strata,
        },
      ],
      texts: [{ role: "legend", id: "legend", text: hold(coverLegend(region, "<product>", "<the accent's plain name>", ground)) }],
    },
    motion: { kind: look === "xerox" ? "copier" : "turn" },
  };
}

/**
 * The spec `compose --frame plate` writes: a pure vector plate (`topo` or `blueprint`) in a curated
 * gallery ground and layout, leaving only the product name, headline, part names, accent and legend to write.
 * @param {{ hash: string, repo: { name: string } }} facts
 * @param {{ plate?: "topo" | "blueprint", commit?: string, date: string, accent?: string, split?: string[], parts?: { id: string, name: string }[], ground?: string, layout?: string, format?: string, seed?: number }} o
 */
export function plateScaffold(facts, { plate = "topo", commit, date, accent, split, parts = [], ground = "obsidian", layout = "editorial", format = "poster", seed }) {
  const P = PLATES[plate] ?? PLATES.topo;
  const color = COVER_GROUNDS[ground]?.colorName ?? "cyan";
  return {
    version: 3,
    frame: "plate",
    facts: facts.hash,
    product: { name: hold("the name customers see, as the product's docs write it"), repo: facts.repo.name, ...(commit ? { commit } : {}), date },
    ground,
    ...(layout && layout !== "classic" ? { layout } : {}),
    ...(format && format !== "poster" ? { format } : {}),
    headline: hold(`one plain sentence about what the product does for a person, at most ${LIMITS.headline} characters`),
    figure: {
      regions: [
        {
          kind: "plate",
          id: plate,
          plate,
          accent: accent ?? hold("the id of the part the product is about, from the list compose printed"),
          ...(split ? { split } : {}),
          ...(seed !== undefined ? { seed } : {}),
          names: Object.fromEntries(parts.map((p) => [p.id, hold(`a plain name for "${p.name}", at most ${LIMITS.partName} characters`)])),
        },
      ],
      texts: [{ role: "legend", id: "legend", text: hold(P.legend("<product>", "<the accent's plain name>", color)) }],
    },
    motion: { kind: P.motion },
  };
}

/**
 * The spec `compose --frame luminous` writes: a moving Collage or Contour, or a still print in any luminous style, with
 * placeholders for product.name, headline, legend, accent, subject.concept, subject.svg, and microType.
 * @param {{ hash: string, repo: { name: string } }} facts
 * @param {{ commit?: string, date: string, accent?: string | string[], theme?: "obsidian" | "alabaster", style?: string, palette?: string, parts?: { id: string, name: string }[], split?: string[], seed?: number }} o
 */
export function luminousScaffold(facts, { commit, date, accent, theme, style, palette, parts = [], split, seed } = {}) {
  if (style === undefined && theme === undefined && palette === undefined) style = "collage";
  const motion = startingMotion({ style, palette, theme });
  const { style: effStyle, palette: effPalette, isLight } = resolveLuminousStyle({ style, palette, theme, motion });
  const effTheme = LUMINOUS_THEMES.includes(theme) ? theme : isLight ? "alabaster" : "obsidian";
  const accentWord = LUMINOUS_PALETTE_WORDS[effPalette] ?? (isLight ? "vermilion" : "crimson");
  const engine = luminousEngine({ style: effStyle, motion });
  const svgHint = engine === "raster"
    ? `self-contained continuous-tone <svg viewBox="0 0 840 1190"> with soft chiaroscuro gradients on a clean ground; dark values become thick vertical ${accentWord} strokes and pale areas stay open straw`
    : engine === "collage"
      ? `draw one object on black in the upper 900px of <svg viewBox="0 0 840 1190">. Use cool gradients, open negative space and a red moving part`
      : engine === "contour"
        ? `draw one object on black in <svg viewBox="0 0 840 1190">. Use a few broad cool faces with clear gaps between them and one red part`
        : `self-contained soft-lit <svg viewBox="0 0 840 1190"> with radialGradient/linearGradient, feGaussianBlur, carved shadow valleys, and one red focal point that prints in ${accentWord}`;
  const legendHint = engine !== "core"
    ? `one short plain sentence explaining what happens in the drawing, at most ${FRAME_ROLES.luminous.legend.max} characters`
    : `${accentWord} marks <the accent's plain name>; one short plain line, at most ${FRAME_ROLES.luminous.legend.max} characters`;
  return {
    version: 3,
    frame: "luminous",
    facts: facts.hash,
    product: { name: hold("the name customers see, as the product's docs write it"), repo: facts.repo.name, ...(commit ? { commit } : {}), date },
    theme: effTheme,
    style: effStyle,
    palette: effPalette,
    ...(motion ? { motion: { ...motion } } : {}),
    headline: hold(`one plain sentence about what the product does for a person, at most ${LIMITS.headline} characters`),
    figure: {
      regions: [
        {
          kind: "luminous",
          id: "luminous",
          accent: accent ?? hold("the id of the part the product is about, from the list compose printed"),
          ...(split ? { split } : {}),
          ...(seed !== undefined ? { seed } : {}),
          subject: {
            concept: hold("one plain sentence describing the bespoke visual metaphor you are drawing for this product"),
            svg: hold(svgHint),
          },
          microType: engine !== "core"
            ? []
            : [
                { text: hold("plain phrase for the glowing accent heart"), u: 0.64, v: 0.32, style: "core" },
                { text: hold("plain phrase for a major zone of the metaphor"), u: 0.72, v: 0.56, style: "part" },
                { text: hold("short quiet whisper beside the lit edge"), u: 0.48, v: 0.74, style: "whisper" },
              ],
        },
      ],
      texts: [
        {
          role: "legend",
          id: "legend",
          text: hold(legendHint),
        },
      ],
    },
  };
}

