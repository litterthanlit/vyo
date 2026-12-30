// Luminous frame unit + browser tests (vyo v3):
// - buildLuminousStrata determinism, LOC conservation, accent matching, empty scan handling
// - compose --frame luminous (--style, --palette, --theme, --facts hint when facts live elsewhere)
// - validateSpec accepting all 5 styles & 5 palettes, backwards-compatible theme-only specs,
//   rejecting bad style/palette/theme, <script>/external URLs in SVG, jargon in microType
// - luminous-subject & luminous-tonal warning on flat rectangle SVG vs passing on soft-lit SVG
// - auto dark/light SVG normalization (same dark-ground SVG renders cleanly across all 5 styles + palettes,
//   and light-ground SVG renders cleanly in dark styles)
// - spec-stem output filenames on vyo render so multiple styles coexist in one folder without overwriting
// - end-to-end vyo sketch & vyo render across all 5 styles (1680x2380 PNG, 280x396 thumb, PDF, metrics)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import vm from "node:vm";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { scanRepo } from "../lib/scan/index.mjs";
import { buildLuminousStrata } from "../lib/luminous-strata.mjs";
import { buildLuminousPayload, embedDrawing, luminousBatchShell, luminousOf, luminousPage, luminousSketchText } from "../lib/luminous-render.mjs";
import { LUMINOUS_CORE_STYLES, LUMINOUS_OPT_IN_STYLES, LUMINOUS_STYLES, LUMINOUS_CORE_PALETTES, LUMINOUS_OPT_IN_PALETTES, LUMINOUS_PALETTES, LUMINOUS_PALETTE_WORDS, LUMINOUS_MOTION, luminousEngine } from "../lib/frame.mjs";
import { luminousScaffold, validateSpec } from "../lib/spec.mjs";
import { CHECKS, runChecks } from "../lib/check.mjs";
import { buildPage, renderPage, renderLuminousBatch, withBrowser } from "../lib/render.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TOOLS = path.join(HERE, "..");
const LIB = path.join(TOOLS, "lib");
const VYO = path.join(TOOLS, "vyo.mjs");
const recipe = scanRepo(path.join(HERE, "fixtures", "recipe"));
const emptyScan = scanRepo(path.join(HERE, "fixtures", "empty"));

const vyo = (...args) => spawnSync(process.execPath, [VYO, ...args], { encoding: "utf8" });

const SOFT_OBSIDIAN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1190">
  <defs>
    <radialGradient id="coolAura" cx="68%" cy="32%" r="48%">
      <stop offset="0%" stop-color="#DDF6FF" stop-opacity="0.98"/>
      <stop offset="30%" stop-color="#48B8E8" stop-opacity="0.88"/>
      <stop offset="65%" stop-color="#2B48A8" stop-opacity="0.58"/>
      <stop offset="100%" stop-color="#090A0D" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="crimsonHeart" cx="50%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#FF7880" stop-opacity="0.98"/>
      <stop offset="40%" stop-color="#E52D38" stop-opacity="0.94"/>
      <stop offset="78%" stop-color="#8A1424" stop-opacity="0.52"/>
      <stop offset="100%" stop-color="#090A0D" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="waterfall" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#6AD2FA" stop-opacity="0.82"/>
      <stop offset="45%" stop-color="#3E68C8" stop-opacity="0.64"/>
      <stop offset="85%" stop-color="#4A2F7A" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="#090A0D" stop-opacity="0"/>
    </linearGradient>
    <filter id="softBlur"><feGaussianBlur stdDeviation="24"/></filter>
    <filter id="canyonBlur"><feGaussianBlur stdDeviation="16"/></filter>
  </defs>
  <rect width="840" height="1190" fill="#000000"/>
  <ellipse cx="590" cy="360" rx="280" ry="300" fill="url(#coolAura)" filter="url(#softBlur)"/>
  <path d="M 430 430 C 520 390, 740 410, 780 560 L 760 1120 L 420 1120 Z" fill="url(#waterfall)" filter="url(#softBlur)"/>
  <polygon points="590,145 430,365 770,385" fill="url(#coolAura)" opacity="0.85"/>
  <path d="M 590 160 L 580 330 L 745 375" stroke="#000000" stroke-width="26" fill="none" filter="url(#canyonBlur)" opacity="0.72"/>
  <ellipse cx="615" cy="340" rx="115" ry="96" fill="url(#crimsonHeart)" filter="url(#softBlur)"/>
  <circle cx="592" cy="175" r="24" fill="#FFFFFF" opacity="0.9" filter="url(#canyonBlur)"/>
</svg>`;

const SOFT_ALABASTER_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1190">
  <defs>
    <linearGradient id="mistHill" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#6B8FA8" stop-opacity="0.75"/>
      <stop offset="50%" stop-color="#A8C0D2" stop-opacity="0.48"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="deepHill" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#22445C" stop-opacity="0.95"/>
      <stop offset="55%" stop-color="#4A7492" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#C8D6E2" stop-opacity="0.25"/>
    </linearGradient>
    <radialGradient id="vermilionTide" cx="55%" cy="50%" r="50%">
      <stop offset="0%" stop-color="#CC262F" stop-opacity="0.96"/>
      <stop offset="55%" stop-color="#D9454E" stop-opacity="0.78"/>
      <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
    <filter id="hillBlur"><feGaussianBlur stdDeviation="20"/></filter>
  </defs>
  <path d="M 380 290 Q 590 210 840 310 L 840 620 L 220 620 Z" fill="url(#mistHill)" filter="url(#hillBlur)"/>
  <path d="M 120 460 Q 460 340 840 470 L 840 1190 L 60 1190 Z" fill="url(#deepHill)" filter="url(#hillBlur)"/>
  <path d="M 160 660 Q 480 580 840 680" stroke="#FFFFFF" stroke-width="24" fill="none" filter="url(#hillBlur)" opacity="0.85"/>
  <ellipse cx="560" cy="610" rx="220" ry="110" fill="url(#vermilionTide)" filter="url(#hillBlur)"/>
  <path d="M 100 840 Q 470 760 840 860 L 840 1190 L 80 1190 Z" fill="url(#deepHill)" opacity="0.88" filter="url(#hillBlur)"/>
</svg>`;

const FLAT_RECT_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1190">
  <rect x="440" y="180" width="320" height="720" fill="#FFFFFF"/>
  <rect x="520" y="340" width="160" height="160" fill="#E52D38"/>
</svg>`;

const SAMPLE_MICRO = [
  { text: "saved recipes", u: 0.56, v: 0.24, style: "part" },
  { text: "the weekly plan", u: 0.62, v: 0.34, style: "core" },
  { text: "one week", u: 0.76, v: 0.44, style: "core" },
  { text: "meal cards", u: 0.68, v: 0.54, style: "part" },
  { text: "shopping list", u: 0.58, v: 0.68, style: "part" },
  { text: "cook what you have", u: 0.72, v: 0.78, style: "part" },
  { text: "fresh ideas", u: 0.54, v: 0.86, style: "whisper" },
  { text: "pantry shelf", u: 0.80, v: 0.62, style: "whisper" },
];

/** A finished spec. "contour" is the still print here; movingContour below is the animated one. */
function filledLuminousSpec({ style = "obsidian", palette, theme, svg } = {}) {
  const spec = luminousScaffold(recipe, {
    commit: "04186f4",
    date: "2026-11-07",
    accent: "area:lib/plan",
    style,
    palette: palette ?? (style === "contour" ? "crimson" : undefined),
    theme,
  });
  if (style === "contour") delete spec.motion;
  const colorWord = LUMINOUS_PALETTE_WORDS[spec.palette] || "crimson";
  spec.product.name = "Pantry";
  spec.headline = "A week of dinners, planned from the recipes you already cook.";
  spec.figure.regions[0].subject.concept = "A glowing crystal prism turning saved recipes into one calm weekly plan.";
  spec.figure.regions[0].subject.svg = svg ?? (style === "alabaster" ? SOFT_ALABASTER_SVG : SOFT_OBSIDIAN_SVG);
  spec.figure.regions[0].microType = SAMPLE_MICRO.map((m) => ({ ...m }));
  spec.figure.texts[0].text = `${colorWord} marks the weekly plan`;
  return spec;
}

test("buildLuminousStrata: deterministic, conserves LOC, matches single/glob/array accents, handles empty scans", () => {
  const a = buildLuminousStrata(recipe, "area:lib/plan");
  const b = buildLuminousStrata(recipe, "area:lib/plan");
  assert.deepEqual(a, b, "buildLuminousStrata is deterministic");

  const expectedLoc = Object.values(recipe.files).reduce((s, f) => s + (f.gen ? 0 : f.loc), 0);
  const expectedFiles = Object.values(recipe.files).filter((f) => !f.gen).length;
  assert.equal(a.totalLoc, expectedLoc, "conserves exact non-generated LOC");
  assert.equal(a.totalFiles, expectedFiles, "conserves exact non-generated file count");
  assert.equal(a.cols, 120);
  assert.equal(a.rows, 170);
  assert.ok(a.slices.length > 0, "produces strata slices");
  assert.ok(a.accentFiles > 0, "matches area:lib/plan accent files");
  assert.ok(Math.abs(a.slices[0].y0 - 0.06) < 1e-6, "starts at y0=0.06");
  assert.ok(Math.abs(a.slices[a.slices.length - 1].y1 - 1.0) < 1e-6, "ends at y1=1.0");
  assert.ok(Array.isArray(a.faultRows), "returns faultRows array");
  assert.ok(a.topRows.length > 0 && a.topRows.length <= 6, "returns up to 6 topRows");

  const multi = buildLuminousStrata(recipe, ["area:lib/plan", "area:lib/ai"]);
  assert.ok(multi.accentFiles >= a.accentFiles, "array of accents matches union");

  const glob = buildLuminousStrata(recipe, "area:lib/*");
  assert.ok(glob.accentFiles >= a.accentFiles, "glob accent matches subtree");

  const empty = buildLuminousStrata(emptyScan, "area:lib/plan");
  assert.equal(empty.totalFiles, 0);
  assert.equal(empty.totalLoc, 0);
  assert.deepEqual(empty.slices, []);
});

test("luminousScaffold, styles x palettes validation, backwards-compatibility, and script compilation", () => {
  const scriptCode = fs.readFileSync(path.join(LIB, "luminous-page.js"), "utf8");
  assert.doesNotThrow(() => new vm.Script(`"use strict"; {\n${scriptCode}\n}`), "luminous-page.js compiles cleanly");
  for (const tStyle of LUMINOUS_OPT_IN_STYLES) {
    const tCode = fs.readFileSync(path.join(LIB, "luminous", "treatments", `${tStyle}.js`), "utf8");
    assert.doesNotThrow(() => new vm.Script(`"use strict"; {\n${tCode}\n}`), `${tStyle}.js compiles cleanly`);
  }

  assert.deepEqual(LUMINOUS_CORE_STYLES, ["obsidian", "alabaster", "optics", "riso", "contour"]);
  assert.deepEqual(LUMINOUS_OPT_IN_STYLES, ["raster", "collage"]);
  assert.deepEqual(LUMINOUS_STYLES, ["obsidian", "alabaster", "optics", "riso", "contour", "raster", "collage"]);
  assert.deepEqual(LUMINOUS_CORE_PALETTES, ["crimson", "pine", "abyss", "vermilion", "cobalt"]);
  assert.deepEqual(LUMINOUS_OPT_IN_PALETTES, ["straw", "prism"]);
  assert.deepEqual(LUMINOUS_PALETTES, ["crimson", "pine", "abyss", "vermilion", "cobalt", "straw", "prism"]);

  // Unfilled scaffold fails validation with clear placeholder messages and palette-matched color words
  for (const [pal, word] of Object.entries(LUMINOUS_PALETTE_WORDS)) {
    if (pal === "prism") continue; // Contour in prism is the animated one, whose placeholders name no colour.
    const raw = luminousScaffold(recipe, { commit: "04186f4", date: "2026-11-07", style: "contour", palette: pal });
    assert.ok(raw.figure.regions[0].subject.svg.includes(word), `subject.svg placeholder mentions ${word} for ${pal}`);
    assert.ok(raw.figure.texts[0].text.includes(word), `legend placeholder mentions ${word} for ${pal}`);
  }
  const raw = luminousScaffold(recipe, { commit: "04186f4", date: "2026-11-07", theme: "obsidian" });
  const rawErrs = validateSpec(raw);
  assert.ok(rawErrs.some((e) => e.includes("product.name: still the placeholder")));
  assert.ok(rawErrs.some((e) => e.includes("headline: still the placeholder")));
  assert.ok(rawErrs.some((e) => e.includes("subject.svg: still the placeholder")));
  assert.ok(rawErrs.some((e) => e.includes("microType: still has placeholder")));

  // Opt-in raster & collage scaffolds resolve dedicated default palettes and empty microType
  const rawRaster = luminousScaffold(recipe, { commit: "04186f4", date: "2026-11-07", style: "raster" });
  assert.equal(rawRaster.palette, "straw");
  assert.equal(rawRaster.theme, "alabaster");
  assert.deepEqual(rawRaster.figure.regions[0].microType, []);
  const rawCollage = luminousScaffold(recipe, { commit: "04186f4", date: "2026-11-07", style: "collage" });
  assert.equal(rawCollage.palette, "prism");
  assert.equal(rawCollage.theme, "obsidian");
  assert.deepEqual(rawCollage.figure.regions[0].microType, []);

  // All 7 styles validate cleanly, produce valid HTML and sketch text
  for (const style of LUMINOUS_STYLES) {
    const spec = filledLuminousSpec({ style });
    if (LUMINOUS_OPT_IN_STYLES.includes(style)) spec.figure.regions[0].microType = [];
    assert.deepEqual(validateSpec(spec), [], `${style} valid spec has 0 validateSpec errors`);
    const findings = runChecks("spec", { spec, facts: recipe, presets: {} });
    assert.deepEqual(findings, [], `${style} valid spec has 0 spec-stage findings`);

    const html = luminousPage(spec, recipe, "");
    assert.ok(html.includes("window.__VYO_LUMINOUS__"), `${style} page embeds payload`);
    assert.ok(html.includes('<canvas id="luminous"'), `${style} page includes canvas`);
    if (LUMINOUS_OPT_IN_STYLES.includes(style)) {
      assert.ok(html.includes(`window.__VYO_TREATMENTS__.${style} =`), `${style} page inlines treatment script`);
      assert.ok(html.includes("Newsreader"), `${style} page embeds Newsreader font`);
    } else {
      assert.ok(!html.includes("window.__VYO_TREATMENTS__.raster =") && !html.includes("window.__VYO_TREATMENTS__.collage ="), `${style} core page omits opt-in treatments`);
    }

    const sketchTxt = luminousSketchText(spec, recipe);
    assert.match(sketchTxt, new RegExp(`^luminous: ${style} style \\(`), `${style} sketch report starts cleanly`);
  }

  // Opt-in raster/collage allow omitting legend and microType completely
  for (const style of LUMINOUS_OPT_IN_STYLES) {
    const minimal = filledLuminousSpec({ style });
    delete minimal.figure.regions[0].microType;
    minimal.figure.texts = [];
    assert.deepEqual(validateSpec(minimal), [], `${style} allows omitted microType and empty texts`);
  }

  // Legacy backwards-compatible spec with theme only (no style or palette) validates & resolves defaults
  const legacyObs = filledLuminousSpec({ style: "obsidian" });
  delete legacyObs.style;
  delete legacyObs.palette;
  assert.deepEqual(validateSpec(legacyObs), [], "legacy theme-only obsidian spec validates cleanly");
  assert.equal(luminousOf(legacyObs, recipe).style, "obsidian");
  assert.equal(luminousOf(legacyObs, recipe).palette, "crimson");

  const legacyAla = filledLuminousSpec({ style: "alabaster" });
  delete legacyAla.style;
  delete legacyAla.palette;
  assert.deepEqual(validateSpec(legacyAla), [], "legacy theme-only alabaster spec validates cleanly");
  assert.equal(luminousOf(legacyAla, recipe).style, "alabaster");
  assert.equal(luminousOf(legacyAla, recipe).palette, "vermilion");

  // New spec with style + palette only (theme omitted) validates cleanly
  const styleOnly = filledLuminousSpec({ style: "optics", palette: "pine" });
  delete styleOnly.theme;
  assert.deepEqual(validateSpec(styleOnly), [], "style-only optics spec validates cleanly");
  assert.equal(luminousOf(styleOnly, recipe).style, "optics");
  assert.equal(luminousOf(styleOnly, recipe).palette, "pine");

  // Reject bad theme, bad style, bad palette
  const badTheme = filledLuminousSpec({ style: "obsidian" });
  badTheme.theme = "dark";
  assert.ok(validateSpec(badTheme).some((e) => /theme: "dark" is not a luminous theme; use obsidian or alabaster/.test(e)));

  const badStyle = filledLuminousSpec({ style: "obsidian" });
  badStyle.style = "neon";
  assert.ok(validateSpec(badStyle).some((e) => /style: "neon" is not a luminous style; use obsidian, alabaster, optics, riso, contour, raster, collage/.test(e)));

  const badPalette = filledLuminousSpec({ style: "obsidian" });
  badPalette.palette = "gold";
  assert.ok(validateSpec(badPalette).some((e) => /palette: "gold" is not a luminous palette; use crimson, pine, abyss, vermilion, cobalt, straw, prism/.test(e)));

  // Reject <script> and external URLs in SVG
  const scriptSvg = filledLuminousSpec({ style: "obsidian" });
  scriptSvg.figure.regions[0].subject.svg = `<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>`;
  assert.ok(validateSpec(scriptSvg).some((e) => /<script> tags are not allowed/.test(e)));

  const extSvg = filledLuminousSpec({ style: "obsidian" });
  extSvg.figure.regions[0].subject.svg = `<svg xmlns="http://www.w3.org/2000/svg"><image href="https://example.com/a.png"/></svg>`;
  assert.ok(validateSpec(extSvg).some((e) => /external http\/https URLs are not allowed/.test(e)));

  // Reject jargon in microType
  const jargonSpec = filledLuminousSpec({ style: "obsidian" });
  jargonSpec.figure.regions[0].microType[0].text = "fast api endpoints";
  assert.ok(validateSpec(jargonSpec).some((e) => /microType\[0\]\.text: jargon: "api", "endpoints"/.test(e)));

  // luminous-subject warns on flat SVG with no gradients/blur/opacity
  const flatSpec = filledLuminousSpec({ style: "obsidian", svg: FLAT_RECT_SVG });
  assert.deepEqual(validateSpec(flatSpec), [], "flat SVG still passes structural schema");
  const flatSpecFindings = runChecks("spec", { spec: flatSpec, facts: recipe, presets: {} });
  assert.ok(flatSpecFindings.some((f) => f.id === "luminous-subject" && f.level === "warn"), "flat SVG warns luminous-subject");
});

test("Luminous rejects inputs that the selected print would silently discard", () => {
  for (const style of LUMINOUS_OPT_IN_STYLES) {
    const spec = filledLuminousSpec({ style });
    assert.match(validateSpec(spec).join("\n"), /microType: .*does not print labels/);
    assert.throws(() => buildPage(spec, recipe), /does not print labels/);
  }
  for (const style of [...LUMINOUS_CORE_STYLES, "collage"]) {
    for (const palette of style === "collage" ? ["straw", "vermilion", "cobalt"] : ["straw", "prism"]) {
      const spec = filledLuminousSpec({ style, palette });
      if (style === "collage") spec.figure.regions[0].microType = [];
      assert.match(validateSpec(spec).join("\n"), /palette: .*unavailable/);
      assert.throws(() => buildPage(spec, recipe), /unavailable/);
    }
  }
});

test("serif prints draw the sixth legend line and flag a pocket too small for it", () => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(path.join(LIB, "luminous", "serif.js"), "utf8"), { window });
  const { layoutQuietSerif, drawQuietSerif } = window.__VYO_SERIF__;
  for (const style of LUMINOUS_OPT_IN_STYLES) {
    const lines = [];
    const ctx = {
      save() {}, restore() {},
      measureText: (s) => ({ width: s.length * 9 }),
      fillText: (line) => lines.push(line),
    };
    const helpers = {
      W: 840, H: 1190, measureTrackedWidth: () => 50,
      wrapTrackedLines: () => ["Title"], drawTrackedText() {},
    };
    const cfg = { style, headline: "Title", legend: "maximum ".repeat(16) + "last." };
    const pocket = { custom: true, typoX: 12, typoY: 12, y: 0, w: 234, h: 600 };
    const layout = () => layoutQuietSerif(ctx, cfg, pocket, helpers);
    drawQuietSerif(ctx, layout(), "#000", helpers);
    assert.equal(lines.length, 6);
    assert.equal(lines.join(" "), cfg.legend);
    pocket.h = 185;
    assert.throws(layout, /subject.sanctuary/);
  }
});

test("CLI compose --frame luminous (--style/--palette/--facts hint), spec-stem outputs, auto-normalization, and all 5 styles", { timeout: 240_000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-luminous-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const factsDir = path.join(tmp, "facts-store");
  fs.mkdirSync(factsDir, { recursive: true });
  const factsFile = path.join(factsDir, "recipe-facts.json");
  const scanRes = vyo("scan", path.join(HERE, "fixtures", "recipe"), "--out", factsFile);
  assert.equal(scanRes.status, 0, scanRes.stderr);

  // 1. compose --frame luminous with --style and --palette in a different dir includes --facts hint
  const specsDir = path.join(tmp, "specs");
  fs.mkdirSync(specsDir, { recursive: true });
  const scaffoldFile = path.join(specsDir, "recipe-riso.json");
  const incompatible = vyo("compose", factsFile, "--frame", "luminous", "--style", "optics", "--palette", "straw", "--out", scaffoldFile);
  assert.notEqual(incompatible.status, 0);
  assert.match(incompatible.stderr, /unavailable for optics/);
  assert.equal(fs.existsSync(scaffoldFile), false);
  const compRes = vyo(
    "compose", factsFile,
    "--frame", "luminous",
    "--style", "riso",
    "--palette", "cobalt",
    "--accent", "area:lib/plan",
    "--out", scaffoldFile,
  );
  assert.equal(compRes.status, 0, compRes.stderr);
  assert.match(compRes.stdout, /luminous riso style, cobalt palette/);
  assert.ok(compRes.stdout.includes(`--facts ${factsFile}`), "composeLuminous prints --facts hint when facts live in another dir");
  const scaffold = JSON.parse(fs.readFileSync(scaffoldFile, "utf8"));
  assert.equal(scaffold.frame, "luminous");
  assert.equal(scaffold.style, "riso");
  assert.equal(scaffold.palette, "cobalt");
  assert.equal(scaffold.theme, "alabaster");
  assert.equal(scaffold.figure.regions[0].accent, "area:lib/plan");

  // compose in same dir as <repo>-facts.json omits redundant --facts hint
  const sameDirSpec = path.join(factsDir, "recipe-obsidian.json");
  const compSame = vyo("compose", factsFile, "--frame", "luminous", "--theme", "obsidian", "--out", sameDirSpec);
  assert.equal(compSame.status, 0, compSame.stderr);
  assert.ok(!compSame.stdout.includes("--facts "), "composeLuminous omits --facts hint when beside <repo>-facts.json");

  const skPlaceholder = vyo("sketch", scaffoldFile, "--facts", factsFile);
  assert.equal(skPlaceholder.status, 0, skPlaceholder.stderr);
  assert.match(skPlaceholder.stdout, /sketch PNG: skipped \(subject\.svg is still a placeholder/);

  const strict = vyo("sketch", scaffoldFile, "--facts", factsFile, "--strict");
  assert.equal(strict.status, 1, strict.stderr);
  assert.equal(strict.stdout, skPlaceholder.stdout);

  // 2. Flat rectangle SVG triggers luminous-tonal warning via vyo check
  const flatFile = path.join(tmp, "flat-poster.json");
  fs.writeFileSync(flatFile, JSON.stringify(filledLuminousSpec({ style: "obsidian", svg: FLAT_RECT_SVG }), null, 2));
  const flatCheck = vyo("check", flatFile, "--facts", factsFile);
  assert.equal(flatCheck.status, 0, flatCheck.stderr);
  assert.match(flatCheck.stderr, /^! luminous-subject:/m, "flat SVG warns luminous-subject");
  assert.match(flatCheck.stderr, /^! luminous-tonal: subject\.svg reads as flat clip-art/m, "flat SVG warns luminous-tonal");

  // 3. Render ALL 5 STYLES in the SAME directory sharing the EXACT SAME dark-ground SOFT_OBSIDIAN_SVG!
  //    Verifies auto dark/light SVG normalization + spec-stem output filenames (zero overwrites) + 1680x2380 PNG + metrics.
  const sharedDir = path.join(tmp, "all-5-styles");
  fs.mkdirSync(sharedDir, { recursive: true });
  const styleCases = [
    { stem: "recipe-obsidian", style: "obsidian", palette: "crimson" },
    { stem: "recipe-alabaster", style: "alabaster", palette: "vermilion" },
    { stem: "recipe-optics", style: "optics", palette: "pine" },
    { stem: "recipe-riso", style: "riso", palette: "cobalt" },
    { stem: "recipe-contour", style: "contour", palette: "abyss" },
  ];

  for (const tc of styleCases) {
    const file = path.join(sharedDir, `${tc.stem}.json`);
    const spec = filledLuminousSpec({ style: tc.style, palette: tc.palette, svg: SOFT_OBSIDIAN_SVG });
    fs.writeFileSync(file, JSON.stringify(spec, null, 2));

    const r = vyo("render", file, "--facts", factsFile);
    assert.equal(r.status, 0, `${tc.style} render failed:\n${r.stdout}\n${r.stderr}`);
    assert.match(r.stdout, /^PASS$/m, `${tc.style} render prints PASS`);
    assert.doesNotMatch(r.stderr, /^✗/m, `${tc.style} render has zero failures`);
    assert.doesNotMatch(r.stderr, /^! luminous-(tonal|accent|subject):/m, `${tc.style} render has zero luminous quality warnings:\n${r.stderr}`);

    const png = path.join(sharedDir, `${tc.stem}.png`);
    const thumb = path.join(sharedDir, `${tc.stem}-thumb.png`);
    const pdf = path.join(sharedDir, `${tc.stem}.pdf`);
    assert.ok(fs.existsSync(png) && fs.existsSync(thumb) && fs.existsSync(pdf), `${tc.style} writes ${tc.stem}.png, -thumb.png, and .pdf`);

    const pngBuf = fs.readFileSync(png);
    assert.equal(pngBuf.readUInt32BE(16), 1680, `${tc.style} PNG width is 1680`);
    assert.equal(pngBuf.readUInt32BE(20), 2380, `${tc.style} PNG height is 2380`);
    const thumbBuf = fs.readFileSync(thumb);
    assert.equal(thumbBuf.readUInt32BE(16), 280, `${tc.style} thumb width is 280`);
    assert.equal(thumbBuf.readUInt32BE(20), 396, `${tc.style} thumb height is 396`);

    // Verify window.__vyoLuminousMetrics directly through renderPage
    const pageReport = await renderPage({ html: buildPage(spec, recipe), base: path.join(sharedDir, `${tc.stem}-metrics`), png: false, pdf: false });
    assert.ok(pageReport.drawn, `${tc.style} pageReport.drawn is true`);
    assert.ok(pageReport.luminous, `${tc.style} exposes __vyoLuminousMetrics`);
    assert.equal(pageReport.luminous.style, tc.style);
    assert.equal(pageReport.luminous.palette, tc.palette);
    assert.equal(pageReport.luminous.sourceIsDark, true, `${tc.style} auto-detected dark-ground source SVG`);
    assert.ok(pageReport.luminous.tonalRichness.activeBins >= 4, `${tc.style} activeBins=${pageReport.luminous.tonalRichness.activeBins} >= 4`);
    assert.ok(pageReport.luminous.tonalRichness.midToneRatio >= 0.18, `${tc.style} midToneRatio=${pageReport.luminous.tonalRichness.midToneRatio} >= 0.18`);
    assert.ok(pageReport.luminous.litShare > 0.12, `${tc.style} litShare=${pageReport.luminous.litShare} > 0.12`);
    assert.ok(pageReport.luminous.accentShare >= 0.03 && pageReport.luminous.accentShare <= 0.45, `${tc.style} accentShare=${pageReport.luminous.accentShare} in [0.03, 0.45]`);
    assert.equal(pageReport.luminous.sanctuaryCollisions, 0, `${tc.style} sanctuaryCollisions === 0`);
    assert.ok(pageReport.luminous.microPlaced >= 5, `${tc.style} microPlaced=${pageReport.luminous.microPlaced} >= 5`);
  }

  // Confirm all 5 spec-stem PNGs still coexist in sharedDir without overwriting each other
  for (const tc of styleCases) {
    assert.ok(fs.existsSync(path.join(sharedDir, `${tc.stem}.png`)), `${tc.stem}.png preserved alongside other styles`);
  }

  // 4. Reverse auto-normalization check: light-ground SOFT_ALABASTER_SVG renders cleanly in dark optics & light contour!
  for (const [style, palette] of [["optics", "crimson"], ["contour", "vermilion"]]) {
    const revSpec = filledLuminousSpec({ style, palette, svg: SOFT_ALABASTER_SVG });
    const revReport = await renderPage({ html: buildPage(revSpec, recipe), base: path.join(sharedDir, `rev-${style}`), png: false, pdf: false });
    assert.ok(revReport.drawn, `light-SVG -> ${style} drawn`);
    assert.equal(revReport.luminous.sourceIsDark, false, `light-SVG -> ${style} detected light-ground source SVG`);
    assert.equal(revReport.luminous.sanctuaryCollisions, 0, `light-SVG -> ${style} has 0 sanctuary collisions`);
    assert.ok(revReport.luminous.litShare > 0.12 && revReport.luminous.accentShare >= 0.03 && revReport.luminous.accentShare <= 0.45);
  }
});

test("luminous labels cite scanned files without printing their paths", () => {
  const spec = filledLuminousSpec();
  const label = spec.figure.regions[0].microType[1];
  label.source = "lib/plan/build.ts";
  const findings = () => runChecks("spec", { spec, facts: recipe, presets: {} }).filter((f) => f.id === "luminous-source");
  assert.deepEqual(validateSpec(spec), []);
  assert.deepEqual(findings(), []);
  const html = buildPage(spec, recipe);
  assert.ok(html.includes(label.text));
  assert.ok(!html.includes(label.source));
  assert.equal(label.source, "lib/plan/build.ts");
  for (const missing of ["lib/missing.ts", "constructor"]) {
    label.source = missing;
    assert.match(findings()[0].message, /microType\[1\].source: .*absent from the scan/);
  }
  label.source = 42;
  assert.ok(validateSpec(spec).some((msg) => msg.includes("microType[1].source")));
});

test("opt-in raster & collage treatments and renderLuminousBatch share Chromium + subject prep bit-for-bit", { timeout: 180_000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-luminous-optin-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));

  const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");

  const rasterSpec = filledLuminousSpec({ style: "raster", palette: "straw", svg: SOFT_ALABASTER_SVG });
  rasterSpec.figure.regions[0].microType = [];
  rasterSpec.figure.texts[0].text = "Saved recipes condense into one calm week of dinners.";

  const collageSpec = filledLuminousSpec({ style: "collage", palette: "prism", svg: SOFT_OBSIDIAN_SVG });
  const animatedSpec = structuredClone(collageSpec);
  animatedSpec.figure.regions[0].microType = [];
  delete collageSpec.motion; // Existing static Collage specs must retain the original renderer.
  collageSpec.figure.regions[0].microType = [];
  collageSpec.figure.texts[0].text = "Dense clusters of recipes turn into one weekly plan.";

  const obsSpec = filledLuminousSpec({ style: "obsidian", palette: "crimson", svg: SOFT_OBSIDIAN_SVG });
  const alaSpec = filledLuminousSpec({ style: "alabaster", palette: "vermilion", svg: SOFT_OBSIDIAN_SVG });

  // Render all styles via one shared renderLuminousBatch call (1 Chromium, 1 warm page, cached subject prep)
  const batchDir = path.join(tmp, "batch");
  const jobs = [
    { name: "obsidian", spec: obsSpec },
    { name: "alabaster", spec: alaSpec },
    { name: "raster", spec: rasterSpec },
    { name: "collage", spec: collageSpec },
    { name: "animated", spec: animatedSpec },
  ].map((j) => ({ ...j, facts: recipe, base: path.join(batchDir, j.name) }));

  const reports = await renderLuminousBatch(jobs, { png: true, pdf: false });
  assert.equal(reports.length, jobs.length);

  for (let i = 0; i < jobs.length; i++) {
    const { name, spec, base } = jobs[i];
    const rep = reports[i];
    assert.equal(rep.errors.length, 0, `${name} has zero page errors`);
    assert.ok(rep.drawn, `${name} drawn is true`);
    assert.equal(rep.luminous.style, spec.style);
    assert.equal(rep.luminous.palette, spec.palette);
    assert.equal(rep.luminous.sanctuaryCollisions, 0, `${name} has zero sanctuary collisions`);
    assert.ok(rep.luminous.litShare > 0.10, `${name} litShare=${rep.luminous.litShare} > 0.10`);

    const findings = runChecks("page", { spec, facts: recipe, presets: {}, page: rep });
    assert.equal(findings.filter((f) => f.level === "fail").length, 0, `${name} passes all page checks: ${JSON.stringify(findings)}`);
    if (name === "raster" || name === "collage") {
      assert.ok(!findings.some((f) => f.id === "luminous-accent"), `${name} does not emit core red-heart warning`);
    }

    const pngBuf = fs.readFileSync(`${base}.png`);
    assert.equal(pngBuf.readUInt32BE(16), 1680, `${name} PNG width is 1680`);
    assert.equal(pngBuf.readUInt32BE(20), 2380, `${name} PNG height is 2380`);
    const thumbBuf = fs.readFileSync(`${base}-thumb.png`);
    assert.equal(thumbBuf.readUInt32BE(16), 280, `${name} thumb width is 280`);
    assert.equal(thumbBuf.readUInt32BE(20), 396, `${name} thumb height is 396`);
  }

  // Verify standalone renderPage matches renderLuminousBatch bit-for-bit across static and animated styles
  const soloDir = path.join(tmp, "solo");
  for (const [name, spec] of [["obsidian", obsSpec], ["raster", rasterSpec], ["animated", animatedSpec]]) {
    const soloBase = path.join(soloDir, name);
    await renderPage({ html: buildPage(spec, recipe), base: soloBase, png: true, pdf: false });
    assert.equal(sha(`${soloBase}.png`), sha(path.join(batchDir, `${name}.png`)), `${name} batch PNG matches standalone renderPage bit-for-bit`);
    assert.equal(sha(`${soloBase}-thumb.png`), sha(path.join(batchDir, `${name}-thumb.png`)), `${name} batch thumb matches standalone renderPage bit-for-bit`);
  }
});

test("new Collage defaults to flight and validates motion independently of covers", () => {
  const spec = filledLuminousSpec({ style: "collage" });
  spec.figure.regions[0].microType = [];
  assert.deepEqual(spec.motion, { kind: "collage", effect: "flight", seconds: 8 });
  assert.equal(luminousScaffold(recipe, {}).style, "collage");
  for (const effect of ["flight", "trace", "join", "dissolve"]) {
    spec.motion.effect = effect;
    assert.deepEqual(validateSpec(spec), []);
  }
  for (const invalid of [{ seconds: 0 }, { seconds: 13 }, { effect: "spin" }, { fps: 90 }, { kind: "turn" }]) {
    const errors = validateSpec({ ...spec, motion: { ...spec.motion, ...invalid } });
    assert.match(errors.join("\n"), /motion/);
  }
  assert.match(validateSpec({ ...spec, style: "obsidian" }).join("\n"), /motion/);
});

test("animated Collage loops deterministically with a stationary caption", async t => {
  const { launchChromium } = await import("../lib/browser.mjs");
  const browser = await launchChromium();
  t.after(() => browser.close());
  for (const effect of ["flight", "trace", "join", "dissolve"]) {
    const spec = filledLuminousSpec({ style: "collage" });
    spec.figure.regions[0].microType = [];
    spec.motion.effect = effect;
    if (effect === "flight") {
      // Include a lower-left red shape to confirm frame 0 has no highlight pop against the loop end.
      spec.figure.regions[0].subject.svg = spec.figure.regions[0].subject.svg.replace("</svg>", '<rect x="60" y="700" width="120" height="120" fill="#ff2020"/></svg>');
    }
    const page = await browser.newPage({ reducedMotion: "reduce" });
    await page.setContent(buildPage(spec, recipe));
    await page.waitForFunction(() => window.__vyoLuminousDone);
    const result = await page.evaluate(() => {
      const canvas = document.querySelector("#luminous");
      const ctx = canvas.getContext("2d");
      const footer = () => ctx.getImageData(0, Math.ceil(canvas.height * 900 / 1190), canvas.width, 200).data;
      const start = canvas.toDataURL(), caption = footer();
      window.motionFrame(0.45);
      const moved = start !== canvas.toDataURL();
      const next = footer();
      // Test just before wrap so phase % 1 exercises the actual end-of-loop return branch.
      window.motionFrame(1 - 1e-12);
      const endMatches = start === canvas.toDataURL();
      window.motionFrame(1);
      return { moved, fixed: caption.every((v, i) => v === next[i]), loop: endMatches && start === canvas.toDataURL() };
    });
    assert.deepEqual(result, { moved: true, fixed: true, loop: true }, effect);
    await page.close();
  }
});

test("animated Collage keeps a max-length legend and its accent bar below the animation clip", async t => {
  const { launchChromium } = await import("../lib/browser.mjs");
  const browser = await launchChromium();
  t.after(() => browser.close());
  const spec = filledLuminousSpec({ style: "collage" });
  spec.figure.regions[0].microType = [];
  spec.figure.texts[0].text = "Background workers watch incoming requests, match each address against registered routes, and hand finished responses back to the browser.";
  assert.deepEqual(validateSpec(spec), []);
  const page = await browser.newPage({ reducedMotion: "reduce" });
  await page.setContent(buildPage(spec, recipe));
  await page.waitForFunction(() => window.__vyoLuminousDone);
  const redPx = await page.evaluate(() => {
    window.motionFrame(0.45);
    const canvas = document.querySelector("#luminous");
    const ctx = canvas.getContext("2d");
    const data = ctx.getImageData(1050, 1800, 80, 340).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 220 && data[i + 1] < 100 && data[i + 2] < 80) count++;
    }
    return count;
  });
  assert.ok(redPx >= 200, `expected intact red legend rule below y=900, found ${redPx} red pixels`);
  await page.close();
});

test("animated Collage exports MP4 and GIF via renderPage --gif", async t => {
  const ff = spawnSync("ffmpeg", ["-version"], { encoding: "utf8" });
  if (ff.error || ff.status !== 0) return t.skip("ffmpeg not available");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-collage-gif-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const spec = filledLuminousSpec({ style: "collage" });
  spec.figure.regions[0].microType = [];
  spec.motion = { kind: "collage", effect: "flight", seconds: 4 };
  const base = path.join(dir, "loop");
  const report = await renderPage({ html: buildPage(spec, recipe), base, png: false, pdf: false, gif: true, motion: spec.motion });
  assert.deepEqual(report.loop, { frames: 120, fps: 30 });
  assert.ok(fs.statSync(`${base}.mp4`).size > 1024, "MP4 written");
  assert.ok(fs.statSync(`${base}.gif`).size > 1024, "GIF written");
});

test("asking for Collage starts an agent-authored animated one, and flags route cleanly", t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-lead-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const facts = path.join(dir, "recipe-facts.json");
  const out = path.join(dir, "poster.json");
  fs.writeFileSync(facts, JSON.stringify(recipe));
  const result = vyo("compose", facts, "--frame", "luminous", "--style", "collage", "--out", out);
  assert.equal(result.status, 0, result.stderr);
  const spec = JSON.parse(fs.readFileSync(out, "utf8"));
  assert.equal(spec.frame, "luminous");
  assert.equal(spec.style, "collage");
  assert.equal(spec.palette, "prism");
  assert.deepEqual(spec.motion, { kind: "collage", effect: "flight", seconds: 8 });

  // --accent and --split without a frame still mean an animated Collage, as they did when Collage was the default.
  const accentOut = path.join(dir, "accent.json");
  const accented = vyo("compose", facts, "--accent", "area:lib/plan", "--split", "area:lib/plan", "--out", accentOut);
  assert.equal(accented.status, 0, accented.stderr);
  const accentSpec = JSON.parse(fs.readFileSync(accentOut, "utf8"));
  assert.equal(accentSpec.frame, "luminous");
  assert.equal(accentSpec.style, "collage");
  assert.equal(accentSpec.figure.regions[0].accent, "area:lib/plan");
  assert.deepEqual(accentSpec.figure.regions[0].split, ["area:lib/plan"]);
  assert.deepEqual(accentSpec.motion, { kind: "collage", effect: "flight", seconds: 8 });

  // Cover/plate flags keep their frame guidance instead of misrouting into luminous.
  const look = vyo("compose", facts, "--look", "xerox", "--out", path.join(dir, "look.json"));
  assert.equal(look.status, 2);
  assert.match(look.stderr, /--look is for --frame cover or --frame plate/);

  // Malformed motion stops vyo sketch before printing motion text or launching Chromium.
  const badSpec = filledLuminousSpec({ style: "collage" });
  badSpec.figure.regions[0].microType = [];
  badSpec.motion = "flight";
  const badPath = path.join(dir, "bad-motion.json");
  fs.writeFileSync(badPath, JSON.stringify(badSpec));
  const badSketch = vyo("sketch", badPath, "--facts", facts);
  assert.equal(badSketch.status, 1);
  assert.match(badSketch.stdout, /✗ spec: motion:/);
  assert.doesNotMatch(badSketch.stdout, /undefined/);

  // Static Collage rendered with --gif points to Collage motion rather than { kind, frames, fps }.
  const staticSpec = filledLuminousSpec({ style: "collage" });
  staticSpec.figure.regions[0].microType = [];
  delete staticSpec.motion;
  const staticPath = path.join(dir, "static-collage.json");
  fs.writeFileSync(staticPath, JSON.stringify(staticSpec));
  const noGif = vyo("render", staticPath, "--facts", facts, "--gif", "--no-png", "--no-pdf");
  assert.equal(noGif.status, 1);
  assert.match(noGif.stderr, /kind: 'collage'/);

  fs.writeFileSync(facts, JSON.stringify(emptyScan));
  const empty = vyo("compose", facts, "--frame", "luminous", "--style", "collage", "--out", path.join(dir, "empty.json"));
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /no parts to draw/);
});

// Two cool faces and a red bar: the least a moving Contour needs, so its lines are quick to work out.
const FACES_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1190"><rect width="840" height="1190" fill="#000"/>
  <path d="M120 180H560L420 620H120Z" fill="#6fefff"/><path d="M180 680H400L360 860H180Z" fill="#2c6cf0"/><path d="M610 240L720 300L560 700L470 660Z" fill="#ff1010"/></svg>`;

function movingContour({ svg = FACES_SVG, seconds = 8, ...over } = {}) {
  const spec = filledLuminousSpec({ style: "contour", svg });
  spec.palette = "prism";
  spec.motion = { kind: "contour", seconds };
  spec.figure.regions[0].microType = [];
  spec.figure.texts[0].text = "The red bar carries the plan.";
  return { ...spec, ...over };
}

test("animated Contour takes one motion in prism, and each mistake gets one plain fix", () => {
  assert.deepEqual(validateSpec(movingContour()), []);
  for (const key of ["palette", "theme"]) {
    const bare = movingContour();
    delete bare[key];
    assert.deepEqual(validateSpec(bare), [], `${key} may be left out`);
    assert.equal(luminousOf(bare, recipe).palette, "prism");
  }
  for (const seconds of [4, 12]) assert.deepEqual(validateSpec(movingContour({ seconds })), []);

  const subject = (over) => {
    const spec = movingContour();
    Object.assign(spec.figure.regions[0].subject, over);
    return spec;
  };
  const labelled = movingContour();
  labelled.figure.regions[0].microType = [{ text: "saved recipes", u: 0.5, v: 0.3 }];
  const still = movingContour();
  delete still.motion;
  still.figure.regions[0].microType = SAMPLE_MICRO;
  const fixedCaption = "motion: an animated contour has a fixed caption; remove sanctuary, refractMaskSvg and refractStrength";
  const seconds = "motion.seconds: a whole number from 4 to 12";
  const cases = [
    [movingContour({ motion: "contour" }), "motion: use { kind: 'contour', seconds: 8 }"],
    [movingContour({ motion: { kind: "contour", effect: "flight", seconds: 8 } }), "motion.effect: contour has one motion; remove effect"],
    [movingContour({ motion: { kind: "collage", seconds: 8 } }), "motion.kind: use contour, the same as style"],
    [movingContour({ motion: { kind: "contour", seconds: 8, fps: 30 } }), "motion.fps: unknown field"],
    [movingContour({ seconds: 3 }), seconds],
    [movingContour({ seconds: 13 }), seconds],
    [movingContour({ seconds: 6.5 }), seconds],
    [movingContour({ palette: "crimson" }), 'palette: "crimson" is unavailable for the animated contour; use prism, or remove motion for the still'],
    [movingContour({ theme: "alabaster" }), "theme: the animated contour is drawn on black; use obsidian, or remove motion for the light still"],
    [still, `palette: "prism" is unavailable for the still contour; add motion { kind: 'contour', seconds: 8 }, or use ${LUMINOUS_CORE_PALETTES.join(", ")}`],
    [labelled, "figure.regions[0].microType: the animated contour does not print labels; use [], or remove motion for the still, which prints them"],
    [subject({ sanctuary: { x: 0, y: 400, w: 300, h: 300 } }), fixedCaption],
    [subject({ refractMaskSvg: FACES_SVG }), fixedCaption],
    [subject({ refractStrength: 0 }), fixedCaption],
    [movingContour({ style: "optics", palette: "pine" }), "motion: only collage and contour move; remove motion for a still, or set style to one of them"],
  ];
  for (const [spec, message] of cases) assert.ok(validateSpec(spec).includes(message), `${message}\n  got: ${validateSpec(spec).join("\n  ")}`);
  assert.throws(() => buildPage(movingContour({ palette: "crimson" }), recipe), /unavailable for the animated contour/);
});

test("compose starts Contour moving, and as today's still for a core palette or the light theme", (t) => {
  const moving = { kind: "contour", seconds: 8 };
  for (const over of [{}, { palette: "prism" }, { theme: "obsidian" }]) {
    const spec = luminousScaffold(recipe, { style: "contour", ...over });
    assert.deepEqual([spec.motion, spec.palette, spec.theme, spec.figure.regions[0].microType], [moving, "prism", "obsidian", []], JSON.stringify(over));
    assert.match(spec.figure.regions[0].subject.svg, /one object on black.*clear gaps.*one red part/);
  }
  for (const [over, palette, theme] of [[{ palette: "abyss" }, "abyss", "obsidian"], [{ palette: "cobalt" }, "cobalt", "alabaster"], [{ theme: "alabaster" }, "vermilion", "alabaster"]]) {
    const spec = luminousScaffold(recipe, { style: "contour", ...over });
    assert.deepEqual([spec.motion, spec.palette, spec.theme], [undefined, palette, theme], JSON.stringify(over));
    assert.ok(spec.figure.regions[0].microType.length, "the still keeps its labels");
  }

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-contour-compose-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const facts = path.join(dir, "recipe-facts.json");
  fs.writeFileSync(facts, JSON.stringify(recipe));
  const compose = (name, ...flags) => {
    const out = path.join(dir, `${name}.json`);
    const run = vyo("compose", facts, ...flags, "--out", out);
    assert.equal(run.status, 0, run.stderr);
    return { said: run.stdout, spec: JSON.parse(fs.readFileSync(out, "utf8")) };
  };
  const live = compose("live", "--frame", "luminous", "--style", "contour");
  assert.deepEqual([live.spec.motion, live.spec.palette], [moving, "prism"]);
  assert.match(live.said, /clear gaps between them/);
  assert.match(live.said, /palettes for contour: prism\./);
  assert.match(live.said, /--gif for GIF and MP4/);
  assert.deepEqual(compose("short", "--style", "contour").spec, live.spec, "--style contour needs no --frame");
  const still = compose("still", "--frame", "luminous", "--style", "contour", "--palette", "pine");
  assert.deepEqual([still.spec.motion, still.spec.palette], [undefined, "pine"]);
  assert.match(still.said, /18 to 28 plain phrases/);
  assert.equal(compose("light", "--frame", "luminous", "--style", "contour", "--theme", "alabaster").spec.motion, undefined);
});

test("one answer says what draws a style, and the framed styles' rules follow it", () => {
  const still = filledLuminousSpec({ style: "contour" });
  const engines = Object.fromEntries(LUMINOUS_STYLES.map((style) => [style, luminousEngine({ style })]));
  assert.deepEqual(engines, { obsidian: "core", alabaster: "core", optics: "core", riso: "core", contour: "core", raster: "raster", collage: "collage" });
  assert.equal(luminousEngine({}), "core");
  assert.equal(luminousEngine(movingContour()), "contour");

  const scripts = (spec) => {
    const html = luminousPage(spec, recipe, "");
    return ["__VYO_SERIF__ =", "__vyoStage =", "__vyoContour =", "__vyoRenderLuminous ="].map((mark) => html.includes(mark));
  };
  assert.deepEqual(scripts(still), [false, false, false, true], "the still Contour loads what it always loaded");
  assert.deepEqual(scripts(movingContour()), [true, true, true, false], "the animated Contour brings its own page");
  const strata = (spec) => luminousPage(spec, recipe, "").includes('"slices":');
  assert.deepEqual([strata(still), strata(movingContour())], [true, false], "the animated Contour leaves out the scan rows it does not draw");

  // A red part of 1% is a finding for a framed print only, and so is a drawing of flat faces.
  const finds = (id, spec) => CHECKS.find((c) => c.id === id).run({ spec, page: { luminous: { accentShare: 0.01, faces: 3, redFaces: 1 } } }).length;
  const flat = filledLuminousSpec({ style: "contour", svg: FACES_SVG });
  for (const id of ["luminous-accent", "luminous-subject"]) assert.deepEqual([finds(id, flat), finds(id, movingContour())], [1, 0], id);
});

test("animated Contour delivers its lines, opens without working them out, and stays sharp", { timeout: 240_000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-contour-page-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const spec = movingContour();
  const base = path.join(dir, "contour");
  const report = await renderPage({ html: buildPage(spec, recipe), base, pdf: false });
  assert.deepEqual(report.errors, []);
  assert.deepEqual(runChecks("page", { spec, facts: recipe, presets: {}, page: report }), []);
  assert.ok(report.luminous.faces === 3 && report.luminous.lines > 10, JSON.stringify(report.luminous));
  assert.ok(report.luminous.litShare > 0.1 && report.luminous.accentShare > 0.05);

  const html = fs.readFileSync(`${base}.html`, "utf8");
  const drawing = JSON.parse(/<script id="drawing" type="application\/json">(.+?)<\/script>/.exec(html)[1]);
  assert.equal(drawing.lines.length, report.luminous.lines);
  assert.equal(html, embedDrawing(buildPage(spec, recipe), drawing), "the lines are the one thing render adds");

  // The batch page draws several posters in turn. Each must come out as it does alone.
  const still = filledLuminousSpec({ style: "contour" });
  const jobs = [["batch-moving", spec], ["batch-still", still]].map(([name, spec]) => ({ spec, facts: recipe, base: path.join(dir, name) }));
  await renderLuminousBatch(jobs, { pdf: false });
  assert.equal(fs.readFileSync(`${jobs[0].base}.html`, "utf8"), html);
  assert.ok(fs.readFileSync(`${jobs[0].base}.png`).equals(fs.readFileSync(`${base}.png`)), "the same print");
  assert.equal(fs.readFileSync(`${jobs[1].base}.html`, "utf8"), buildPage(still, recipe), "a still beside it carries no lines");

  const black = movingContour({ svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 1190"><rect width="840" height="1190" fill="#000"/></svg>' });
  const blank = /^Contour needs a visible subject\. Draw a light object on black\.$/;
  await assert.rejects(renderPage({ html: buildPage(black, recipe), base: path.join(dir, "black"), pdf: false }), { message: blank });
  await assert.rejects(renderLuminousBatch([{ spec: black, facts: recipe, base: path.join(dir, "black") }], { pdf: false }), { message: blank });

  const hostile = embedDrawing(buildPage(spec, recipe), { ...drawing, faces: ["</script><script>window.broken = true</script>"] });
  assert.equal(hostile.match(/<script/g).length, html.match(/<script/g).length, "text in the lines cannot open a script");

  await withBrowser(async (browser) => {
    const open = async (page, content) => {
      const file = path.join(dir, "open.html");
      fs.writeFileSync(file, content);
      page.asked = [];
      page.on("request", (r) => { if (!/^(data:|blob:)/.test(r.url()) && r.url() !== `file://${file}`) page.asked.push(r.url()); });
      // Working the lines out again fails the page, so a page that draws has used the ones it carries.
      await page.addInitScript(() => {
        let engine;
        Object.defineProperty(window, "__vyoContour", { get: () => engine, set: (v) => (engine = { ...v, lines: () => { throw new Error("worked out again"); } }) });
      });
      await page.goto(`file://${file}`);
      await page.waitForFunction(() => window.__vyoLuminousDone);
      return page;
    };
    const still = { viewport: { width: 840, height: 1190 }, reducedMotion: "reduce" };

    const bare = await open(await browser.newPage(still), buildPage(spec, recipe));
    assert.equal(await bare.evaluate(() => window.__vyoLuminousError), "worked out again");
    const page = await open(await browser.newPage(still), html);
    assert.equal(await page.evaluate(() => window.__vyoLuminousError), null);

    const seen = await page.evaluate(() => {
      const canvas = document.querySelector("#luminous"), ctx = canvas.getContext("2d");
      const foot = canvas.height * 900 / 1190;
      const at = (phase) => { window.motionFrame(phase); return { all: canvas.toDataURL(), words: ctx.getImageData(0, foot, canvas.width, canvas.height - foot).data.join() }; };
      const first = canvas.toDataURL(), start = at(0);
      const during = [0.25, 0.3, 0.45, 0.6, 0.7].map(at);
      return {
        opensOnStill: first === start.all,
        moves: during.every((f) => f.all !== start.all),
        wordsStay: during.every((f) => f.words === start.words),
        // Just before the wrap, so the real end of the loop is drawn and not phase 0 again.
        closes: at(1 - 1e-12).all === start.all && at(1).all === start.all,
      };
    });
    assert.deepEqual(seen, { opensOnStill: true, moves: true, wordsStay: true, closes: true });

    // The still waits under reduced motion; Space and Enter start and stop it.
    const canvas = page.locator("#luminous");
    const shot = () => page.evaluate(() => document.querySelector("#luminous").toDataURL());
    const changes = async () => { const was = await shot(); await page.waitForTimeout(400); return was !== await shot(); };
    await page.evaluate(() => window.motionFrame(0.4));
    assert.equal(await changes(), false, "reduced motion starts paused");
    await canvas.focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(1800); // past the held still
    assert.equal(await changes(), true, "Space plays");
    await page.keyboard.press("Enter");
    assert.equal(await changes(), false, "Enter pauses");
    assert.deepEqual([await canvas.getAttribute("role"), await canvas.getAttribute("aria-label")], ["button", "Play or pause animation"]);
    const about = await page.evaluate(() => document.getElementById(document.querySelector("#luminous").getAttribute("aria-describedby")).textContent);
    assert.equal(about, [`${spec.product.name}.`, spec.headline, spec.figure.regions[0].subject.concept, spec.figure.texts[0].text].join(" "));

    // One canvas pixel for each pixel on screen, before and after a resize.
    const width = () => page.evaluate(() => document.querySelector("#luminous").width);
    assert.equal(await width(), 840);
    await page.setViewportSize({ width: 420, height: 900 });
    await page.waitForFunction(() => document.querySelector("#luminous").width === 420, null, { timeout: 5000 });
    assert.deepEqual(page.asked, [], "the page asks for nothing");

    // The longest legend, drawn mid-loop, keeps its red bar whole under the art.
    const wordy = movingContour();
    wordy.figure.texts[0].text = "Background workers watch incoming requests, match each address against registered routes, and hand finished responses back to the browser.";
    assert.deepEqual(validateSpec(wordy), []);
    const long = await open(await browser.newPage(still), embedDrawing(buildPage(wordy, recipe), drawing));
    const bar = await long.evaluate(() => {
      window.motionFrame(0.45);
      const canvas = document.querySelector("#luminous"), data = canvas.getContext("2d").getImageData(525, 900, 40, 170).data;
      let red = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 220 && data[i + 1] < 100 && data[i + 2] < 80) red++;
      return red;
    });
    assert.equal(bar, 28 * 4, "the legend's red bar is whole");
  });
});

test("animated Contour warns when nothing is red and when everything is", { timeout: 120_000 }, async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-contour-red-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const found = async (name, svg) => {
    const spec = movingContour({ svg });
    const page = await renderPage({ html: buildPage(spec, recipe), base: path.join(dir, name), png: false, pdf: false });
    return runChecks("page", { spec, facts: recipe, presets: {}, page });
  };
  const warns = (message) => [{ id: "luminous-accent", level: "warn", message }];
  assert.deepEqual(await found("one-red-part", FACES_SVG), []);
  assert.deepEqual(await found("no-red", FACES_SVG.replace("#ff1010", "#3aa0ff")),
    warns("no part of the drawing is red, so the loop has nothing to end on; paint the part where the action happens red in subject.svg"));
  assert.deepEqual(await found("all-red", FACES_SVG.replace("#6fefff", "#ff1010").replace("#2c6cf0", "#ff1010")),
    warns("every part of the drawing is red, so none stands out; keep one part red and paint the rest of the object blue in subject.svg"));
});

test("animated Contour works end to end from the command line, alone and beside other styles", { timeout: 600_000 }, (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-contour-cli-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const facts = path.join(dir, "recipe-facts.json");
  fs.writeFileSync(facts, JSON.stringify(recipe));
  const write = (name, spec) => {
    const file = path.join(dir, `${name}.json`);
    fs.writeFileSync(file, JSON.stringify(spec));
    return file;
  };
  const sha = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const run = (...args) => {
    const r = vyo(...args);
    assert.equal(r.status, 0, `${args[0]}: ${r.stdout}\n${r.stderr}`);
    assert.doesNotMatch(r.stderr, /^[✗!]/m, args[0]);
    return r.stdout;
  };
  const file = write("moving", movingContour({ seconds: 4 }));

  const sketch = run("sketch", file, "--strict");
  assert.match(sketch, /^motion: contour over 4s/m);
  assert.match(sketch, /^metrics: lit=\d+%, accent=\d+%, \d+ lines on 3 faces$/m);
  assert.ok(fs.existsSync(path.join(dir, "moving-sketch.png")));
  assert.match(run("check", file), /^PASS$/m);

  const ffmpeg = spawnSync("ffmpeg", ["-version"]).status === 0;
  const made = run("render", file, ...(ffmpeg ? ["--gif"] : []));
  assert.match(made, /^PASS$/m);
  for (const suffix of [".html", ".png", "-thumb.png", ".pdf"]) assert.ok(made.includes(`moving${suffix}`), suffix);
  if (ffmpeg) {
    const probe = (name) => spawnSync("ffprobe", ["-v", "error", "-count_frames", "-select_streams", "v", "-show_entries", "stream=width,height,nb_read_frames", "-of", "csv=p=0", path.join(dir, name)], { encoding: "utf8" }).stdout.trim();
    assert.equal(probe("moving.mp4"), "840,1190,120");
    assert.equal(probe("moving.gif"), "560,793,80");
  }

  const still = filledLuminousSpec({ style: "contour" });
  const collage = filledLuminousSpec({ style: "collage" });
  collage.figure.regions[0].microType = [];
  run("series", file, write("still", still), write("collage", collage), "--out", path.join(dir, "series"));
  assert.ok(fs.statSync(path.join(dir, "series.png")).size > 1024);

  const noMotion = vyo("render", path.join(dir, "still.json"), "--gif", "--no-png", "--no-pdf");
  assert.equal(noMotion.status, 1);
  assert.match(noMotion.stderr, /add motion \{ kind: 'contour', seconds: 8 \} and palette prism/);

  const wordy = movingContour();
  wordy.figure.texts[0].text = "W".repeat(120);
  const tooLong = vyo("render", write("wordy", wordy), "--no-pdf");
  assert.equal(tooLong.status, 1);
  assert.equal(tooLong.stderr.split("\n")[0], "✗ The caption is too long. Shorten the product name, headline or legend.");
  assert.doesNotMatch(tooLong.stderr, /\n +at /, "a page failure is a sentence, not a stack");
});

test("core styles print the whole legend and fail copy that runs off the sheet", { timeout: 240_000 }, async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-luminous-copy-"));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const legend = "Red marks the weekly plan, cool bands are your saved recipes, and the thin lines below them hold the shopping list you take shopping.";
  assert.ok(legend.length >= 130 && legend.length <= 140, `legend is ${legend.length} characters`);
  // Runs before the page's own scripts, so it records what the canvas was really asked to print.
  const spy = `<script>(() => { const draw = CanvasRenderingContext2D.prototype.fillText; window.ink = []; CanvasRenderingContext2D.prototype.fillText = function (text, ...at) { window.ink.push(String(text)); return draw.call(this, text, ...at); }; })()</script>`;
  const specWith = ({ style, sanctuary, headline, text } = {}) => {
    const spec = filledLuminousSpec({ style, svg: SOFT_OBSIDIAN_SVG });
    if (sanctuary) spec.figure.regions[0].subject.sanctuary = sanctuary;
    if (headline) spec.headline = headline;
    if (text) spec.figure.texts[0].text = text;
    assert.deepEqual(validateSpec(spec), []);
    return spec;
  };

  await withBrowser(async (browser) => {
    const findings = async (spec, name) => {
      const report = await renderPage({ html: buildPage(spec, recipe), base: path.join(tmp, name), png: false, pdf: false, browser });
      return runChecks("page", { spec, facts: recipe, page: report }).filter((f) => f.id === "luminous-copy");
    };

    for (const style of LUMINOUS_CORE_STYLES) {
      const spec = specWith({ style, text: legend });
      const page = await browser.newPage({ viewport: { width: 840, height: 1190 }, reducedMotion: "reduce" });
      await page.setContent(buildPage(spec, recipe).replace("<head>", `<head>${spy}`), { waitUntil: "load" });
      await page.waitForFunction(() => window.__vyoLuminousDone === true);
      const printed = await page.evaluate(() => window.ink.join(" "));
      await page.close();
      assert.ok(printed.includes(legend), `${style} prints every word of the legend`);
      assert.deepEqual(await findings(spec, `long-${style}`), [], `${style} long legend`);
    }

    const off = async (name, over, expected) => {
      const found = await findings(specWith(over), name);
      assert.ok(found.every((f) => f.level === "fail"), name);
      assert.deepEqual(found.map((f) => /^the (\w+) runs off the sheet \(its (\w+) edge at \d+px, the sheet's at \d+px\); shorten it, or move subject\.sanctuary to give it room$/.exec(f.message)?.slice(1).join(" ") ?? f.message), expected, name);
    };
    await off("right", { sanctuary: { x: 700, y: 420, w: 140, h: 300 } }, ["header right", "headline right", "legend right"]);
    await off("bottom", { sanctuary: { x: 40, y: 1080, w: 420, h: 110 } }, ["headline bottom", "legend bottom"]);
    await off("word", { headline: "Internationalisation-of-housekeeping-and-bookkeeping-for-every-household" }, ["headline right"]);
    await off("fits", { sanctuary: { x: 40, y: 420, w: 380, h: 300 } }, []);
  });

  const facts = path.join(tmp, "facts.json");
  const file = path.join(tmp, "off-sheet.json");
  fs.writeFileSync(facts, JSON.stringify(recipe));
  fs.writeFileSync(file, JSON.stringify(specWith({ sanctuary: { x: 700, y: 420, w: 140, h: 300 } })));
  const render = vyo("render", file, "--facts", facts, "--no-pdf");
  assert.equal(render.status, 1, `${render.stdout}\n${render.stderr}`);
  assert.match(render.stderr, /^✗ luminous-copy: /m);
});

// Records the family and weight of every run of text a page measures or draws.
const TYPE_SPY = `<script>window.__typed = new Set(); for (const name of ["fillText", "strokeText", "measureText"]) {
  const real = CanvasRenderingContext2D.prototype[name];
  CanvasRenderingContext2D.prototype[name] = function (...args) {
    const [, weight, family] = /^(?:(bold|\\d+) )?[\\d.]+px "?([^",]+)/.exec(this.font);
    window.__typed.add(family + " " + (weight === "bold" ? 700 : weight ?? 400));
    return real.apply(this, args);
  };
}</script>`;
const embedded = (html) => [...html.matchAll(/@font-face\{font-family:"([^"]+)";font-weight:(\d+)/g)].map((m) => `${m[1]} ${m[2]}`).sort();

/** Open a page and give back the faces it set type in, after `draw` has run in it. */
async function typedOn(browser, html, draw = () => {}, arg) {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  try {
    await page.setContent(html.replace("<head>", () => `<head>${TYPE_SPY}`), { waitUntil: "load" });
    await page.evaluate(draw, arg);
    await page.waitForFunction(() => window.__vyoLuminousDone === true);
    assert.equal(await page.evaluate(() => window.__vyoLuminousError), null);
    return (await page.evaluate(() => [...window.__typed])).sort();
  } finally {
    await page.close();
  }
}

test("each luminous page carries exactly the faces it sets type in, and a batch carries them all", async (t) => {
  const plain = (over) => {
    const spec = filledLuminousSpec(over);
    spec.figure.regions[0].microType = [];
    return spec;
  };
  const stillCollage = plain({ style: "collage" });
  delete stillCollage.motion;
  const specs = {
    core: filledLuminousSpec({ style: "obsidian" }),
    raster: plain({ style: "raster" }),
    "still collage": stillCollage,
    "moving collage": plain({ style: "collage" }),
    "moving contour": movingContour(),
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-faces-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

  await withBrowser(async (browser) => {
    for (const [name, spec] of Object.entries(specs)) {
      const html = buildPage(spec, recipe);
      assert.deepEqual(embedded(html), await typedOn(browser, html), name);
    }

    const payloads = [specs.core, specs["moving contour"]].map((spec) => buildLuminousPayload(spec, recipe));
    const shell = luminousBatchShell("window.fontsReady = document.fonts.ready;", payloads);
    const typed = await typedOn(browser, shell, async (all) => {
      await window.__vyoRenderLuminous(all[0]);
      await window.__vyoRenderContour(all[1]);
    }, payloads);
    assert.deepEqual(embedded(shell), typed, "a batch of a framed print and a moving Contour");

    // A page that lost a face it needs fails the font check.
    const short = buildPage(specs["moving collage"], recipe).replace(/@font-face\{font-family:"Newsreader"[^}]*\}/, "");
    const report = await renderPage({ html: short, base: path.join(dir, "short"), png: false, pdf: false, browser });
    assert.deepEqual(CHECKS.find((c) => c.id === "fonts").run({ spec: specs["moving collage"], page: report }), ["Newsreader 400 did not load"]);
  });
});

test("every luminous style and palette is refused in one sentence or draws without a page error", async () => {
  const rows = [
    ...LUMINOUS_STYLES.map((style) => ({ style })),
    ...Object.entries(LUMINOUS_MOTION).map(([style, motion]) => ({ style, motion })),
    { theme: "obsidian" },
    { theme: "alabaster" },
  ];
  const drawable = [];
  for (const { style, motion, theme } of rows) {
    const base = motion && style === "contour" ? movingContour() : filledLuminousSpec({ style });
    if (motion) base.motion = motion;
    else delete base.motion;
    if (!style) delete base.style;
    if (theme) base.theme = theme;
    if (luminousEngine(base) !== "core") base.figure.regions[0].microType = [];
    for (const palette of LUMINOUS_PALETTES) {
      const name = `${style ?? `no style, ${theme} theme`}${motion ? " moving" : ""} in ${palette}`;
      const spec = { ...base, palette };
      const errors = validateSpec(spec);
      assert.ok(errors.length <= 1, `${name}: ${errors.join(" | ")}`);
      if (!errors.length) drawable.push({ name, payload: buildLuminousPayload(spec, recipe) });
    }
  }

  const failed = [];
  await withBrowser(async (browser) => {
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.setContent(luminousBatchShell("window.fontsReady = document.fonts.ready;", drawable.map((d) => d.payload)), { waitUntil: "load" });
    for (const { name, payload } of drawable) {
      const draw = luminousEngine(payload) === "contour" ? "__vyoRenderContour" : "__vyoRenderLuminous";
      const error = await page.evaluate(([draw, p]) => window[draw](p).then(() => null, (e) => e.message), [draw, payload]);
      if (error || errors.length) failed.push(`${name}: ${error ?? errors.join(" | ")}`);
      errors.length = 0;
    }
  });
  assert.deepEqual(failed, []);
});

test("a light palette with no style composes alabaster, and the dark prints refuse it", (t) => {
  const refused = (palette, style) => `"${palette}" is unavailable for ${style}; use crimson, pine, abyss, or print ${palette} with style alabaster, riso or contour`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vyo-light-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const facts = path.join(dir, "recipe-facts.json");
  fs.writeFileSync(facts, JSON.stringify(recipe));
  const compose = (...flags) => vyo("compose", facts, "--frame", "luminous", ...flags, "--out", path.join(dir, "out.json"), "--force");
  const written = () => JSON.parse(fs.readFileSync(path.join(dir, "out.json"), "utf8"));

  for (const palette of ["vermilion", "cobalt"]) {
    for (const flags of [[], ["--theme", "alabaster"]]) {
      const run = compose("--palette", palette, ...flags);
      assert.equal(run.status, 0, run.stderr);
      assert.deepEqual([written().style, written().palette, written().theme], ["alabaster", palette, "alabaster"]);
      assert.match(run.stdout, /luminous alabaster style/);
    }
    for (const [flags, style] of [[["--theme", "obsidian"], "obsidian"], [["--style", "obsidian"], "obsidian"], [["--style", "optics"], "optics"]]) {
      const run = compose("--palette", palette, ...flags);
      assert.equal(run.status, 2, run.stdout);
      assert.ok(run.stderr.includes(`--palette ${refused(palette, style)}\n`), run.stderr);
    }
    const spec = filledLuminousSpec({ style: "optics" });
    assert.deepEqual(validateSpec({ ...spec, palette }), [`palette: ${refused(palette, "optics")}`]);
  }
  const dark = compose("--palette", "pine");
  assert.equal(dark.status, 0, dark.stderr);
  assert.deepEqual([written().style, written().theme], ["obsidian", "obsidian"]);
  assert.match(dark.stdout, /palettes for obsidian: crimson, pine, abyss\./);
});
