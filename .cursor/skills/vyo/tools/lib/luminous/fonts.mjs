// Cached font-face embedding for Luminous HTML pages.
// Caches base64 payloads per process so batch renders never re-read or re-encode font binaries.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONT_DIR = path.join(HERE, "..", "..", "..", "fonts");

/** Core fonts bundled into every luminous HTML page. */
export const LUMINOUS_FONTS = [
  ["Commit Mono", 400, "commit-400.otf", "font/otf"],
  ["Commit Mono", 700, "commit-700.otf", "font/otf"],
  ["Inter Display", 600, "inter-display-600.woff2", "font/woff2"],
];

/** Additional editorial serif face bundled for opt-in treatments (raster, collage) and shared batch shells. */
export const LUMINOUS_SERIF_FONTS = [
  ["Newsreader", 400, "newsreader-400.ttf", "font/ttf"],
];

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

/** Return `@font-face` CSS for a luminous style. Core styles keep exact 3 core faces; opt-in styles include Newsreader. */
export function luminousFontFaces(style, { includeAll = false } = {}) {
  const needsSerif = includeAll || style === "raster" || style === "collage";
  const list = needsSerif ? [...LUMINOUS_FONTS, ...LUMINOUS_SERIF_FONTS] : LUMINOUS_FONTS;
  return list.map(fontFaceRule).join("\n");
}
