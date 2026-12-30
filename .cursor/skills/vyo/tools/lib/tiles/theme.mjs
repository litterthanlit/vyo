// The sheet, colours and words a tiles poster may use. Pure: the spec's rules, the drawing and compose share it.

/** The sheet in the SVG's own units, which are the PNG's pixels. The art stands on `foot`, inside the margins. */
export const PAGE = { width: 2160, height: 2700, margin: 108, foot: 2160 };
/** The same sheet in CSS px: render screenshots it at 2x. */
export const TILES_SHEET = { width: PAGE.width / 2, height: PAGE.height / 2 };
/** The drawing's own units: 36 across between the margins, 40 down, 40 at the foot. */
export const FIELD = { width: 36, height: 40 };
export const SPAN = PAGE.width - 2 * PAGE.margin;
/** Grids compose may pick by itself, coarse to fine. A spec may name any whole number in the range. */
export const COLUMNS = [12, 18, 24, 27, 36, 54];
export const COLUMN_RANGE = [9, 54];
export const LETTER = 0.56; // a letter's size as a share of its cell
export const INK = "#0b0b0c";
export const BRAND = "#ff6a2b"; // Vyo's own orange, kept off every other project's poster
export const GROUNDS = { paper: "#f3f1ea", straw: "#f3c843", pink: "#f5a9cb" };
export const COLOURS = {
  pine: "#35b47c", abyss: "#3b82f6", pink: "#f5a9cb", crimson: "#e03c4e", lilac: "#b9a5f3",
  straw: "#f3c843", cobalt: "#2350f0", bone: "#e4dcc6", mint: "#a5dfcb", paper: "#f3f1ea",
};
export const MIN_COLOURS = 4;
/** The palette without the ground's own colour, as hex. */
export const inksOf = (palette, ground) => palette.map((name) => COLOURS[name]).filter((hex) => hex !== GROUNDS[ground]);
/** Orders proved on the example posters: the first colours go to the biggest folders. */
export const PALETTES = [
  ["pine", "abyss", "straw", "pink", "crimson", "mint", "lilac", "cobalt"],
  ["crimson", "pink", "abyss", "straw", "lilac", "pine", "cobalt"],
  ["abyss", "pine", "crimson", "straw", "pink", "lilac", "cobalt", "mint"],
  ["abyss", "straw", "pine", "crimson", "lilac", "paper", "cobalt", "mint"],
];

/** What one tile stands for: the word the caption must use, and the caption compose writes. */
export const UNITS = {
  file: { noun: "file", caption: "{count} files, one tile each. Bigger tile, more lines." },
  function: { noun: "function", caption: "{count} named functions, one tile each. Bigger tile, more lines." },
  block: { noun: "block", caption: "{count} blocks of code, one tile each. Bigger tile, more lines." },
  line: { noun: "line", caption: "{count} lines of code, one tile each. Bigger tile, longer line." },
  folder: { noun: "folder", caption: "{count} folders, one tile each. Bigger tile, more lines." },
  group: { noun: "group", caption: "{count} groups of up to {per} {of}s, one tile each. Bigger tile, more lines." },
};
export const UNIT_NAMES = Object.keys(UNITS);
export const captionFor = ({ unit, units, of, per }) => {
  const text = UNITS[unit].caption.replace("{per}", per).replace("{of}", of);
  return units.length === 1 ? text.replace(/^(\{count\}(?: named)? \w+?)s\b/, "$1").replace(" each", "") : text;
};

export const HEADLINE = { lines: 2, words: 8 };
export const TYPE = { head: { y: 2349, size: 121.5, lead: 135 }, foot: 2592, caption: 26, name: [121.5, 60], track: -0.022, gap: 60 };
export const CAPTION_MAX = 100;
