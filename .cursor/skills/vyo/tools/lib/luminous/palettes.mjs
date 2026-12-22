// Luminous palette definitions and style/ground resolution. Pure module.
import { LUMINOUS_CORE_PALETTES, LUMINOUS_CORE_STYLES, LUMINOUS_STYLES, LUMINOUS_PALETTES, LUMINOUS_MOTION, luminousEngine, motionText } from "../frame.mjs";

// Only advertise grounds with a distinct implementation in the selected renderer.
const ENGINE_PALETTES = {
  core: LUMINOUS_CORE_PALETTES,
  raster: LUMINOUS_PALETTES,
  collage: ["prism", "crimson", "pine", "abyss"],
  contour: ["prism"],
};

// These two print light on a dark ground, and their page code reads colours that only the dark palettes have.
const DARK_ONLY = ["obsidian", "optics"];
const isLightPalette = (palette) => LUMINOUS_PALETTE_DEFS[palette]?.mode === "light";

export function palettesFor(spec) {
  const allowed = ENGINE_PALETTES[luminousEngine(spec)];
  return DARK_ONLY.includes(resolveLuminousStyle(spec).style) ? allowed.filter((palette) => !isLightPalette(palette)) : allowed;
}

/** What is wrong with a spec's palette, given its style and motion, or undefined. */
export function paletteError(spec) {
  const { style, palette: resolved } = resolveLuminousStyle(spec);
  const palette = spec.palette ?? resolved;
  const allowed = palettesFor(spec);
  if (allowed.includes(palette)) return;
  if (luminousEngine(spec) === "contour") return `"${palette}" is unavailable for the animated contour; use prism, or remove motion for the still`;
  if (style === "contour" && palette === "prism") {
    return `"prism" is unavailable for the still contour; add motion ${motionText("contour")}, or use ${allowed.join(", ")}`;
  }
  if (DARK_ONLY.includes(style) && LUMINOUS_CORE_PALETTES.includes(palette)) {
    const light = LUMINOUS_CORE_STYLES.filter((s) => !DARK_ONLY.includes(s));
    return `"${palette}" is unavailable for ${style}; use ${allowed.join(", ")}, or print ${palette} with style ${light.slice(0, -1).join(", ")} or ${light.at(-1)}`;
  }
  return `"${palette}" is unavailable for ${style}. Choose ${allowed.join(", ")}`;
}

export const LUMINOUS_PALETTE_DEFS = {
  crimson: { mode: "dark", colorWord: "crimson", paper: "#090A0D", contourPaper: "#0C0D11", ink: "#FFFFFF", hot: "#E52D38" },
  pine: { mode: "dark", colorWord: "amber", paper: "#0A1311", contourPaper: "#0B1412", ink: "#F7FBF9", hot: "#F2542D" },
  abyss: { mode: "dark", colorWord: "cyan", paper: "#070C18", contourPaper: "#090E1B", ink: "#F6FAFF", hot: "#00C8FF" },
  vermilion: { mode: "light", colorWord: "vermilion", paper: "#F2F3F6", risoPaper: "#F6F3EB", contourPaper: "#EFECE6", ink: "#111316", hot: "#CC262F" },
  cobalt: { mode: "light", colorWord: "cobalt", paper: "#EFECE6", risoPaper: "#F4F1EA", contourPaper: "#EFECE6", ink: "#111316", hot: "#1B4DFF" },
  // Opt-in editorial palettes for Raster (warm straw & deep indigo) and Collage (deep black & prism jewels)
  straw: { mode: "light", colorWord: "indigo", paper: "#EFE2BE", risoPaper: "#EFE2BE", contourPaper: "#EFE2BE", ink: "#152347", hot: "#152347" },
  prism: { mode: "dark", colorWord: "prism", paper: "#050507", contourPaper: "#050507", ink: "#F5F2EA", hot: "#FF3022" },
};

export const LUMINOUS_GROUNDS = {
  obsidian: { paper: "#090A0D", ink: "#FFFFFF", hot: "#E23848" },
  alabaster: { paper: "#F2F3F6", ink: "#111316", hot: "#CC262F" },
};

/**
 * The motion a fresh scaffold starts with, or undefined for a still. Collage always moves. Contour moves too, unless a
 * core palette or the light theme asks for the still print.
 */
export function startingMotion({ style, palette, theme }) {
  if (style === "contour" && (theme === "alabaster" || (palette ?? "prism") !== "prism")) return undefined;
  return LUMINOUS_MOTION[style];
}

/** A light core palette asks for a light print, unless the dark theme is asked for by name. */
const wantsLight = (spec) => spec?.theme === "alabaster" || (spec?.theme !== "obsidian" && LUMINOUS_CORE_PALETTES.includes(spec?.palette) && isLightPalette(spec.palette));

/** Resolve effective print style, palette, polarity, and legacy theme from a luminous spec. */
export function resolveLuminousStyle(spec) {
  const style = LUMINOUS_STYLES.includes(spec?.style)
    ? spec.style
    : wantsLight(spec)
      ? "alabaster"
      : "obsidian";
  const defaultLight = style === "alabaster" || style === "riso" || style === "raster" || (style === "contour" && spec?.theme === "alabaster");
  const defaultPalette = style === "raster"
    ? "straw"
    : style === "collage" || luminousEngine(spec) === "contour"
      ? "prism"
      : defaultLight
        ? "vermilion"
        : "crimson";
  const palette = LUMINOUS_PALETTES.includes(spec?.palette) ? spec.palette : defaultPalette;
  const paletteIsLight = isLightPalette(palette);
  const isLight = style === "alabaster" || style === "riso" || ((style === "contour" || style === "raster") && paletteIsLight);
  const theme = isLight ? "alabaster" : "obsidian";
  return { style, palette, isLight, theme };
}

/** Return the CSS/token ground colors `{ paper, ink, hot }` for a luminous spec. */
export function luminousGroundFor(spec) {
  const { style, palette, isLight } = resolveLuminousStyle(spec);
  const def = LUMINOUS_PALETTE_DEFS[palette] ?? (isLight ? LUMINOUS_PALETTE_DEFS.vermilion : LUMINOUS_PALETTE_DEFS.crimson);
  if (style === "collage") {
    return { paper: def.mode === "dark" ? def.paper : "#050507", ink: "#F5F2EA", hot: def.hot };
  }
  const paper = style === "riso"
    ? (def.risoPaper ?? "#F6F3EB")
    : style === "contour"
      ? (def.contourPaper ?? def.paper)
      : def.paper;
  return { paper, ink: def.ink, hot: def.hot };
}
