// Cached font-face embedding for Luminous HTML pages.
// Caches base64 payloads per process so batch renders never re-read or re-encode font binaries.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { luminousEngine } from "../frame.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(HERE, "..", "..", "..", "fonts");

const MONO = ["Commit Mono", 400, "commit-400.otf", "font/otf"];
const MONO_BOLD = ["Commit Mono", 700, "commit-700.otf", "font/otf"];
const GROTESQUE = ["Inter Display", 600, "inter-display-600.woff2", "font/woff2"];
const SERIF = ["Newsreader", 400, "newsreader-400.ttf", "font/ttf"];

// The faces each way of setting type uses, and no others: a face is up to 217 KB of the HTML file.
const FACES = {
  core: [MONO, MONO_BOLD, GROTESQUE], // luminous-page.js
  print: [SERIF], // serif.js: Raster and still Collage
  moving: [SERIF, GROTESQUE], // the caption in stage.js
};

/** The faces a luminous poster sets type in, as `[family, weight, file, type]`. */
export const luminousFaces = (spec) => FACES[luminousEngine(spec) === "core" ? "core" : spec.motion ? "moving" : "print"];

const ruleCache = new Map();

function fontFaceRule([family, weight, file, type]) {
  const key = `${family}:${weight}:${file}`;
  if (ruleCache.has(key)) return ruleCache.get(key);
  const where = path.join(FONT_DIR, file);
  if (!fs.existsSync(where)) throw new Error(`fonts missing in ${FONT_DIR} (${file}): reinstall @litterthanlit/vyo`);
  const rule = `@font-face{font-family:"${family}";font-weight:${weight};src:url(data:${type};base64,${fs.readFileSync(where).toString("base64")})}`;
  ruleCache.set(key, rule);
  return rule;
}

/** Return `@font-face` CSS for every face the posters in `specs` set type in, each once. */
export const luminousFontFaces = (specs) => [...new Set(specs.flatMap(luminousFaces))].map(fontFaceRule).join("\n");
