// Facade re-exporting the modular Luminous pipeline (palettes, cached fonts, composition, HTML & batch shell).
export { LUMINOUS_FONTS, LUMINOUS_SERIF_FONTS, luminousFontFaces } from "./luminous/fonts.mjs";
export { LUMINOUS_PALETTE_DEFS, LUMINOUS_GROUNDS, resolveLuminousStyle, luminousGroundFor } from "./luminous/palettes.mjs";
export {
  luminousOf,
  buildLuminousPayload,
  luminousPage,
  luminousBatchShell,
  luminousSketchText,
  coreLuminousScript,
  treatmentScriptFor,
} from "./luminous/compose.mjs";
