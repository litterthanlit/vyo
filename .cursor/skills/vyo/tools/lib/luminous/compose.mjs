// Luminous composition, payload builder, cached script loader, HTML generator, and sketch text.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildLuminousStrata } from "../luminous-strata.mjs";
import { partsFromFacts } from "../parts.mjs";
import { SHEET } from "../geometry.mjs";
import { luminousEngine } from "../frame.mjs";
import { paletteError, resolveLuminousStyle, luminousGroundFor } from "./palettes.mjs";
import { luminousFontFaces } from "./fonts.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const LIB = path.join(HERE, "..");

// The browser scripts of each engine beside the core page, in the order they load. Later ones use what earlier ones set.
const ENGINE_SCRIPTS = {
  core: [],
  raster: ["serif.js", "treatments/raster.js"],
  collage: ["serif.js", "treatments/collage.js"],
  contour: ["serif.js", "stage.js", "contour-motion.js", "treatments/contour.js"],
};

const specCache = new WeakMap();
const scriptCache = new Map();

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = (v) => JSON.stringify(v).replace(/</g, "\\u003c");

function readCachedScript(filePath) {
  if (scriptCache.has(filePath)) return scriptCache.get(filePath);
  const code = fs.readFileSync(filePath, "utf8").replace(/<\/script/gi, "<\\/script");
  scriptCache.set(filePath, code);
  return code;
}

/** Return the cached core luminous browser engine source. */
export function coreLuminousScript() {
  return readCachedScript(path.join(LIB, "luminous-page.js"));
}

function scriptsOf(payload) {
  const engine = luminousEngine(payload);
  // Collage is the one engine that also prints without motion.
  const motion = engine === "collage" && payload.motion ? ["stage.js", "collage-motion.js"] : [];
  return [...ENGINE_SCRIPTS[engine], ...motion];
}

/** The script tags `payloads` need beside the core page, each script once. */
const scriptTags = (payloads) =>
  [...new Set(payloads.flatMap(scriptsOf))].map((file) => `<script>${readCachedScript(path.join(HERE, file))}</script>`).join("");

/**
 * Compute the luminous frame model once per spec object: region, real codebase strata,
 * style, palette, theme, product metadata, copy, soft-lit subject, microType, and deterministic seed.
 */
export function luminousOf(spec, facts) {
  if (specCache.has(spec)) return specCache.get(spec);
  const region = spec.figure.regions.find((r) => r.kind === "luminous");
  const rawAccent = region?.accent;
  const accentIds = Array.isArray(rawAccent)
    ? rawAccent.filter((a) => typeof a === "string" && !a.trim().startsWith("…"))
    : typeof rawAccent === "string" && !rawAccent.trim().startsWith("…")
      ? [rawAccent]
      : [];
  const strata = buildLuminousStrata(facts, accentIds, { pitch: 7, seed: region?.seed });
  const { style, palette, isLight, theme } = resolveLuminousStyle(spec);
  const legend = spec.figure.texts.find((t) => t.role === "legend")?.text ?? "";
  const subject = region?.subject ?? {};
  const microType = Array.isArray(region?.microType) ? region.microType : [];
  const out = {
    region,
    strata,
    style,
    palette,
    isLight,
    theme,
    product: spec.product,
    headline: spec.headline,
    legend,
    subject,
    microType,
    seed: strata.seed,
  };
  specCache.set(spec, out);
  return out;
}

/** Build the browser payload for a luminous spec + facts pair (with evidence paths stripped). */
export function buildLuminousPayload(spec, facts) {
  const { style, palette, theme, product, headline, legend, strata, subject, microType, seed } = luminousOf(spec, facts);
  const problem = paletteError(spec);
  if (problem) throw new Error(`palette: ${problem}`);
  const engine = luminousEngine(spec);
  if (engine !== "core" && microType.length) {
    throw new Error(`${style} does not print labels. Omit microType or use [].`);
  }
  const ground = luminousGroundFor(spec);
  const areas = new Map();
  const printRow = ({ label, area, ...row }) => {
    if (!areas.has(area)) areas.set(area, areas.size);
    return { ...row, area: areas.get(area) };
  };
  return {
    style,
    palette,
    theme,
    ground,
    motion: spec.motion,
    product,
    headline,
    legend,
    subject,
    seed,
    // Animated Contour draws from the SVG alone. In a large repo the strata would be most of its file.
    strata: engine === "contour" ? undefined : { ...strata, slices: strata.slices.map(printRow), topRows: strata.topRows.map(printRow) },
    microType: microType.map(({ source, ...label }) => label),
  };
}

// Where an animated Contour's lines go. Spec text cannot forge the tag: the page escapes every "<" it writes.
const drawingTag = (drawing) => `<script id="drawing" type="application/json">${drawing ? json(drawing) : ""}</script>`;

/** Put the lines a page worked out into its HTML, so that opening it draws them at once. Other pages are returned unchanged. */
export const embedDrawing = (html, drawing) => (drawing ? html.replace(drawingTag(), () => drawingTag(drawing)) : html);

/** Build one self-contained HTML page for the luminous frame. */
export function luminousPage(spec, facts, prelude) {
  const payload = buildLuminousPayload(spec, facts);
  const G = payload.ground;
  const engine = luminousEngine(spec);
  // Animated Contour draws its own page, so it carries its lines in place of the core script.
  const contour = engine === "contour";
  const core = contour ? "" : `<script>${coreLuminousScript()}</script>`;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(payload.product.name)} luminous poster</title><style>
${luminousFontFaces(engine)}
* { box-sizing: border-box; margin: 0; padding: 0 }
:root { --paper:${G.paper}; --ink:${G.ink}; --hot:${G.hot} }
html, body { background: var(--paper) }
.sheet { position: relative; width: ${SHEET.width}px; height: ${SHEET.height}px; overflow: hidden; background: var(--paper); color: var(--ink) }
#luminous { position: absolute; left: 0; top: 0; width: ${SHEET.width}px; height: ${SHEET.height}px; display: block }
${payload.motion ? `@media screen { body { display:grid;place-items:center;min-height:100vh } .sheet, #luminous { width:min(100vw,70.5882353vh);height:auto;aspect-ratio:840/1190 } #luminous { cursor:pointer } }` : ""}
</style><script>${prelude}</script></head><body><div class="sheet">
<canvas id="luminous" width="${SHEET.width}" height="${SHEET.height}"></canvas>
</div><script>window.__VYO_LUMINOUS__ = ${json(payload)};</script>${contour ? drawingTag() : ""}${scriptTags([payload])}${core}</body></html>`;
}

/**
 * Build a reusable blank luminous batch shell HTML with the core page and every font and engine script `payloads` need,
 * so `renderLuminousBatch` can render N styles on one warm page sharing subject preprocessing.
 */
export function luminousBatchShell(prelude, payloads) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Vyo luminous batch</title><style>
${luminousFontFaces(payloads.map(luminousEngine).find((engine) => engine !== "core") ?? "core")}
* { box-sizing: border-box; margin: 0; padding: 0 }
:root { --paper:#090A0D; --ink:#FFFFFF; --hot:#E52D38 }
html, body { background: var(--paper) }
.sheet { position: relative; width: ${SHEET.width}px; height: ${SHEET.height}px; overflow: hidden; background: var(--paper); color: var(--ink) }
#luminous { position: absolute; left: 0; top: 0; width: ${SHEET.width}px; height: ${SHEET.height}px; display: block }
</style><script>${prelude}</script></head><body><div class="sheet">
<canvas id="luminous" width="${SHEET.width}" height="${SHEET.height}"></canvas>
</div><script>window.__VYO_LUMINOUS_DEFER__ = true;</script>${scriptTags(payloads)}<script>${coreLuminousScript()}</script></body></html>`;
}

/** Print a crisp CLI sketch report for a luminous poster. */
export function luminousSketchText(spec, facts) {
  const { strata, style, palette, isLight, theme, subject, microType } = luminousOf(spec, facts);
  const defaultSanctuary = spec.motion ? { x: 0, y: 900, w: 840, h: 290 } : isLight ? { x: 0, y: 0, w: 540, h: 252 } : { x: 0, y: 392, w: 396, h: 350 };
  const sBox = subject?.sanctuary && Number.isFinite(subject.sanctuary.x) ? subject.sanctuary : defaultSanctuary;
  const svgStr = typeof subject?.svg === "string" ? subject.svg : "";
  const svgReady = svgStr.trim().length > 0 && !svgStr.trim().startsWith("…") && /<svg\b/i.test(svgStr);
  const core = microType.filter((m) => m?.style === "core").length;
  const whisper = microType.filter((m) => m?.style === "whisper").length;
  const part = microType.length - core - whisper;

  const parts = partsFromFacts(facts);
  const totalLoc = parts.reduce((s, p) => s + p.loc, 0) || 1;
  const width = Math.max(20, ...parts.map((p) => p.id.length));
  const pct = (n) => `${(Math.round(n * 1000) / 10).toFixed(1)}%`;

  const lines = [
    `luminous: ${style} style (${palette} palette, ${theme} theme); ${strata.totalFiles} files, ${strata.totalLoc.toLocaleString("en-US")} lines, ${strata.totalImports} imports, ${strata.slices.length} strata slices (${strata.accentFiles} accent files, ${strata.faultRows.length} fault rows)`,
    `concept: ${typeof subject?.concept === "string" ? subject.concept : "(missing)"}`,
    spec.motion ? `motion: ${spec.motion.effect ?? spec.motion.kind} over ${spec.motion.seconds}s, click to pause. The upper 900px hold the drawing.` :
    `subject: ${svgReady ? `soft-lit SVG (${svgStr.length} bytes)` : "placeholder / not yet authored"}; refractMask: ${subject?.refractMaskSvg ? "custom SVG" : "auto-derived"}, strength: ${subject?.refractStrength ?? 1}`,
    `sanctuary: x=${sBox.x} y=${sBox.y} w=${sBox.w} h=${sBox.h} (${subject?.sanctuary ? "custom" : `default ${theme}`})`,
    `microType: ${microType.length} phrases (${core} core, ${part} part, ${whisper} whisper)`,
  ];
  if (parts.length) {
    lines.push("areas (id, share, lines, files, scanned name):");
    for (const p of parts.slice(0, 12)) {
      lines.push(`  ${p.id.padEnd(width)}  ${pct(p.loc / totalLoc).padStart(6)}  ${String(p.loc).padStart(6)}  ${String(p.files).padStart(4)}  ${p.name}`);
    }
  }
  return lines.join("\n") + "\n";
}
