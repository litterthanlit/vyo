// The rules a tiles spec must pass before anything is drawn, and the scaffold compose writes. Pure, like lib/spec.mjs,
// which calls `checkTiles` for a spec whose frame is "tiles".
import { parsePath } from "../geometry.mjs";
import { rowsOf } from "./object.mjs";
import { CAPTION_MAX, COLOURS, COLUMN_RANGE, FIELD, GROUNDS, HEADLINE, LETTER, MIN_COLOURS, PALETTES, SPAN, UNITS, UNIT_NAMES, captionFor, inksOf } from "./theme.mjs";

export const TILES_KEYS = {
  spec: ["version", "frame", "facts", "product", "headline", "ground", "palette", "seed", "figure", "source", "audience"],
  figure: ["regions", "texts"],
  region: ["kind", "id", "unit", "data", "object", "passage"],
  object: ["note", "layers", "mask", "columns", "dissolve"],
  layer: ["as", "path", "clip"],
  passage: ["file", "from", "swell", "open"],
  text: ["role", "id", "text"],
  source: ["package", "registry", "version", "licence", "credit"],
};
const LAYERS = 24;
const PATH = 4000;
const NOTE = 200;

const isStr = (v) => typeof v === "string";
const isObj = (v) => !!v && typeof v === "object" && !Array.isArray(v);
const inRange = (v, lo, hi) => typeof v === "number" && v >= lo && v <= hi;
const list = (names) => names.map((n) => `"${n}"`).join(", ");
const HOW = `a closed SVG path in absolute or relative M L H V C Q A Z, on a field ${FIELD.width} units wide and ${FIELD.height} tall, y down, standing on y ${FIELD.height}`;

/** What a colour or a stroke setting on the spec should say instead. */
const ELSEWHERE = {
  motion: "motion: a tiles poster is a still; remove motion",
  style: "style: only the luminous frame takes style; remove style",
  theme: `theme: tiles take a ground instead; remove theme and set ground to ${list(Object.keys(GROUNDS))}`,
  hot: "hot: tiles have no accent word; remove hot",
  accent: "accent: tiles have no accent; the palette colours the folders, so remove accent",
};

/** Every problem in a tiles spec's own fields; lib/spec.mjs has already read version, frame, facts and product. */
export function checkTiles(spec, err, { placeholder, problems }) {
  const held = (v) => isStr(v) && v.trim().startsWith(placeholder);
  const keys = (obj, allowed, where) => { for (const k of Object.keys(obj)) if (!allowed.includes(k)) err(`${where}${k}: ${(!where && ELSEWHERE[k]?.slice(k.length + 2)) || "unknown field"}`); };
  keys(spec, TILES_KEYS.spec, "");

  const lines = spec.headline;
  if (!Array.isArray(lines) || !lines.length || lines.length > HEADLINE.lines || !lines.every(isStr)) err('headline: a list of one or two lines, like ["Puts a map", "on any website."]');
  else if (lines.some(held)) err(`headline: still the placeholder; write what the project does in at most ${HEADLINE.words} plain words, over one or two lines`);
  else if (lines.some((l) => !l.trim())) err("headline: an empty line; write it or remove it");
  else {
    const text = lines.join(" ");
    const n = text.trim().split(/\s+/).length;
    if (n > HEADLINE.words) err(`headline: ${n} words; at most ${HEADLINE.words}`);
    for (const p of problems(text)) err(`headline: ${p} in "${text}"`);
  }

  if (!Object.hasOwn(GROUNDS, spec.ground ?? "")) err(`ground: ${spec.ground === undefined ? "missing" : `"${spec.ground}" is not a tiles ground`}; use ${list(Object.keys(GROUNDS))}`);
  if (!Array.isArray(spec.palette)) err(`palette: a list of ${MIN_COLOURS} or more of ${list(Object.keys(COLOURS))}, the most used first`);
  else {
    const odd = spec.palette.filter((c) => !Object.hasOwn(COLOURS, c));
    if (odd.length) err(`palette: ${list(odd)} ${odd.length === 1 ? "is not a tiles colour" : "are not tiles colours"}; use ${list(Object.keys(COLOURS))}`);
    else if (new Set(spec.palette).size !== spec.palette.length) err("palette: a colour is listed twice; list each once");
    else if (Object.hasOwn(GROUNDS, spec.ground ?? "") && inksOf(spec.palette, spec.ground).length < MIN_COLOURS) err(`palette: ${inksOf(spec.palette, spec.ground).length} colours besides the ground; use ${MIN_COLOURS} or more, or touching tiles would match`);
  }
  if (spec.seed !== undefined && !(Number.isInteger(spec.seed) && inRange(spec.seed, 0, 2147483647))) err("seed: a whole number from 0 to 2147483647");
  if (spec.source !== undefined) {
    if (!isObj(spec.source)) err("source: must be { package, registry, version, licence, credit }");
    else {
      keys(spec.source, TILES_KEYS.source, "source.");
      for (const [k, v] of Object.entries(spec.source)) if (!isStr(v)) err(`source.${k}: must be text`);
    }
  }
  if (spec.audience !== undefined && !isStr(spec.audience)) err("audience: must be text");

  const fig = spec.figure;
  if (!isObj(fig)) return err("figure: missing");
  keys(fig, TILES_KEYS.figure, "figure.");
  const region = Array.isArray(fig.regions) && fig.regions.length === 1 && isObj(fig.regions[0]) ? fig.regions[0] : null;
  if (!region || region.kind !== "tiles") return err('figure.regions: tiles take exactly one region, { "kind": "tiles", … }');
  const at = "figure.regions[0]";
  keys(region, TILES_KEYS.region, `${at}.`);
  if (region.id !== undefined && !(isStr(region.id) && /^[a-z][a-z0-9-]*$/.test(region.id))) err(`${at}.id: lowercase letters, digits and dashes`);
  if (!UNIT_NAMES.includes(region.unit)) err(`${at}.unit: "${region.unit}" is not a unit; use ${list(UNIT_NAMES)}`);
  if (!isStr(region.data) || !/^[\w][\w. -]*\.json$/.test(region.data)) err(`${at}.data: the name of the data file compose wrote beside this spec, with no folder`);
  checkObject(region.object, `${at}.object`, err, keys, held);
  checkPassage(region.passage, `${at}.passage`, err, keys);

  const t = Array.isArray(fig.texts) && fig.texts.length === 1 && isObj(fig.texts[0]) ? fig.texts[0] : null;
  if (!t || t.role !== "caption") return err('figure.texts: tiles take exactly one text, { "role": "caption", "id": "caption", "text": … }');
  for (const k of Object.keys(t)) if (!TILES_KEYS.text.includes(k)) err(`figure.texts[0].${k}: tiles place the caption themselves; remove ${k}`);
  const where = "figure.texts[0].text";
  if (!isStr(t.text) || !t.text.trim()) err(`${where}: missing`);
  else {
    if (!/^\{count\} \S/.test(t.text)) err(`${where}: must start with "{count} ", which prints the true number of tiles`);
    else if (UNITS[region.unit] && !new RegExp(`^\\{count\\} (\\S+ )?${UNITS[region.unit].noun}s?\\b`, "i").test(t.text)) err(`${where}: must say what one tile is; start it "{count} ${UNITS[region.unit].noun}s"`);
    if (t.text.length > CAPTION_MAX) err(`${where}: ${t.text.length} characters; at most ${CAPTION_MAX}`);
    for (const p of problems(t.text)) err(`${where}: ${p} in "${t.text}"`);
  }
}

function checkObject(o, at, err, keys, held) {
  if (!isObj(o)) return err(`${at}: missing; draw one object as { note, layers }`);
  keys(o, TILES_KEYS.object, `${at}.`);
  if (held(o.note)) err(`${at}.note: still the placeholder; name the object and say what turns into tiles`);
  else if (!isStr(o.note) || !o.note.trim()) err(`${at}.note: missing; name the object and say what turns into tiles`);
  else if (o.note.length > NOTE) err(`${at}.note: ${o.note.length} characters; at most ${NOTE}`);
  const [lo, hi] = COLUMN_RANGE;
  if (o.columns !== undefined && !(Number.isInteger(o.columns) && inRange(o.columns, lo, hi))) {
    const px = Number.isFinite(o.columns) && o.columns > hi ? ` (${o.columns} columns would print letters ${Math.round((SPAN / o.columns) * LETTER)}px tall; ${Math.round((SPAN / hi) * LETTER)}px is the smallest that reads)` : "";
    err(`${at}.columns: a whole number from ${lo} to ${hi}${px}, or leave it out`);
  }
  if (o.dissolve !== undefined && !inRange(o.dissolve, 0, 4)) err(`${at}.dissolve: a number from 0, a clean seam, to 4`);
  if ((o.layers === undefined) === (o.mask === undefined)) return err(`${at}: draw it as layers or as a mask, one of the two`);
  if (o.mask !== undefined) {
    if (!Array.isArray(o.mask) || !o.mask.length || !o.mask.every((r) => isStr(r) && /^[T#. ]*$/.test(r))) return err(`${at}.mask: a list of rows, one character to a cell: T for text, # for tiles, . for empty`);
    if (o.columns === undefined) return err(`${at}.columns: a mask needs its number of columns`);
    if (o.mask.some((r) => r.length > o.columns)) err(`${at}.mask: a row is wider than its ${o.columns} columns`);
    if (o.mask.length > rowsOf(o.columns)) err(`${at}.mask: ${o.mask.length} rows; ${o.columns} columns leave room for ${rowsOf(o.columns)}`);
    for (const [c, what] of [["T", "text"], ["#", "tiles"]]) if (!o.mask.some((r) => r.includes(c))) err(`${at}.mask: no ${what}; mark some cells ${c}`);
    return;
  }
  if (!Array.isArray(o.layers) || !o.layers.length || o.layers.length > LAYERS) return err(`${at}.layers: a list of 1 to ${LAYERS} layers, painted in order`);
  o.layers.forEach((l, i) => {
    const w = `${at}.layers[${i}]`;
    if (!isObj(l)) return err(`${w}: must be { as, path }`);
    keys(l, TILES_KEYS.layer, `${w}.`);
    if (!["text", "tiles", "cut"].includes(l.as)) err(`${w}.as: "${l.as}"; use "text", "tiles" or "cut"`);
    if (l.clip !== undefined && typeof l.clip !== "boolean") err(`${w}.clip: true or false`);
    if (held(l.path)) return err(`${w}.path: still the placeholder; draw your object as ${HOW}`);
    if (!isStr(l.path) || !l.path.trim()) return err(`${w}.path: missing; ${HOW}`);
    if (l.path.length > PATH) return err(`${w}.path: ${l.path.length} characters; at most ${PATH}`);
    const { error } = parsePath(l.path);
    if (error) err(`${w}.path: ${error}; draw ${HOW}`);
  });
  for (const as of ["text", "tiles"]) if (!o.layers.some((l) => l?.as === as)) err(`${at}.layers: no layer is "${as}"; an object is part source text and part tiles`);
}

function checkPassage(p, at, err, keys) {
  if (!isObj(p)) return err(`${at}: missing; compose writes it`);
  keys(p, TILES_KEYS.passage, `${at}.`);
  for (const k of ["file", "from"]) if (!isStr(p[k]) || !p[k].trim()) err(`${at}.${k}: missing; compose writes it`);
  if (p.swell !== undefined && !inRange(p.swell, 0, 12)) err(`${at}.swell: a number from 0 to 12, how many cells from the seam punctuation turns solid`);
  if (p.open !== undefined && !inRange(p.open, 0, 1)) err(`${at}.open: a number from 0 to 1, the share of words that lose their black`);
}

/** The spec compose writes: everything the repo decides filled in, the words and the drawing left to the agent. */
export function tilesScaffold(facts, data, { file, commit, date, ground = "paper", seed, placeholder }) {
  const hold = (s) => `${placeholder} ${s}`;
  const palette = PALETTES[(parseInt(facts.hash.slice(0, 8), 16) || 0) % PALETTES.length].filter((c) => COLOURS[c] !== GROUNDS[ground]);
  return {
    version: 3,
    frame: "tiles",
    facts: facts.hash,
    product: { name: hold("the name customers see, as the product's docs write it"), repo: facts.repo.name, ...(commit ? { commit } : {}), date },
    headline: [hold(`what it does, in at most ${HEADLINE.words} plain words,`), hold("broken over two lines")],
    ground,
    palette,
    ...(seed !== undefined ? { seed } : {}),
    figure: {
      regions: [
        {
          kind: "tiles",
          id: "tiles",
          unit: data.unit,
          data: file,
          object: {
            note: hold("the object, in one plain sentence, and what turns from text into tiles"),
            dissolve: 1,
            layers: [
              { as: "text", path: hold(`the part made of source text: ${HOW}`) },
              { as: "tiles", path: hold("the part made of tiles, on the same field") },
            ],
          },
          passage: { file: data.passage.file, from: data.passage.from },
        },
      ],
      texts: [{ role: "caption", id: "caption", text: captionFor(data) }],
    },
  };
}
