// The four directions as plain paths. One table of numbers each, on a declared grid.
export const INK = "#0b0b0c", PAPER = "#f3f1ea", ORANGE = "#ff6a2b";
export const RED = "#e03c4e", GREEN = "#35b47c", BLUE = "#3b82f6", PINK = "#f5a9cb";

const n = (v) => +v.toFixed(3);
const poly = (...pts) => `M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L")}z`;
const box = (x, y, w, h = w) => poly([x, y], [x + w, y], [x + w, y + h], [x, y + h]);
const fill = (c, d) => `<path fill="${c}" d="${d}"/>`;
const at = (x, y, s, body) => `<g transform="translate(${n(x)} ${n(y)})${s === 1 ? "" : ` scale(${n(s)})`}">${body}</g>`;

// Drawn lowercase. x-height 20, descender 7.5, slashes 7 wide with a slightly lighter right stroke
// (diagonals to the right read heavier), a deep crotch, and an o that overshoots by 0.4.
const V = poly([0, 0], [7, 0], [11.5, 13.2], [15.8, 0], [22.6, 0], [15.4, 20], [7.4, 20]);
const Y = poly([0, 0], [7, 0], [11.6, 12.4], [15.8, 0], [22.6, 0], [12.8, 27.5], [6, 27.5], [8.05, 21.76]);
const O = "M10.8 -.4C17.6 -.4 21.6 3.6 21.6 10S17.6 20.4 10.8 20.4 0 16.4 0 10 4 -.4 10.8 -.4zM10.8 5.4C8.2 5.4 6.7 7 6.7 10S8.2 14.6 10.8 14.6 14.9 13 14.9 10 13.4 5.4 10.8 5.4z";
const VY = 23.6, YO = 22.6, WORD = VY + YO + 21.6;
const glyph = (c, d, x) => at(x, 0, 1, `<path fill="${c}" fill-rule="evenodd" d="${d}"/>`);
const word = (c) => glyph(c, V, 0) + glyph(c, Y, VY) + glyph(c, O, VY + YO);
const yo = (c) => glyph(c, Y, 0) + glyph(c, O, YO);

// A. Slab 8 wide, leaning 6 in 22. Tiles 5, 7 and 10: each about twice the area of the last.
// The first tile bites the foot of the slab: its top left corner sits on the slab's edge.
const climb = (ink, a, b, c) =>
  a === ink
    ? fill(ink, poly([0, 0], [8, 0], [8 + (6 * 17) / 22, 17], [14, 17], [14, 10], [16, 10], [16, 0], [26, 0], [26, 10], [21, 10], [21, 17], [17.5, 17], [17.5, 22], [6, 22]))
    : fill(ink, poly([0, 0], [8, 0], [8 + (6 * 17) / 22, 17], [8 + (6 * 17) / 22, 22], [6, 22])) + fill(a, box(12.5, 17, 5)) + fill(b, box(14, 10, 7)) + fill(c, box(16, 0, 10));
const climbSmall = (ink) => fill(ink, poly([0, 1], [5, 1], [8.143, 12], [8.143, 15], [4, 15])) + fill(ORANGE, box(8, 12, 3)) + fill(BLUE, box(9, 8, 4)) + fill(GREEN, box(9, 1, 7));
const climbWord = (ink, ...t) => climb(ink, ...t) + at(27.4, 0, 1.1, yo(ink));

// B. A straight quote: two wedges, 11 wide at the top and 5.5 at the foot, mirrored on x = 14.
const quote = (a, b) => fill(a, poly([0, 0], [11, 0], [13, 24], [7.5, 24])) + fill(b, poly([17, 0], [28, 0], [20.5, 24], [15, 24]));
const quoteSmall = (a, b) => fill(a, poly([0, 1], [6, 1], [7, 15], [4, 15])) + fill(b, poly([10, 1], [16, 1], [12, 15], [9, 15]));
const quoteWord = (a, b, w) => quote(a, b) + at(29.2, 0, 1.2, yo(w));

// C. The poster's 24-unit tile, 5-unit-class strokes, 17 tall.
const TV = poly([2.4, 3.5], [8.2, 3.5], [12.05, 14.4], [15.8, 3.5], [21.6, 3.5], [15.3, 20.5], [8.7, 20.5]);
const TY = poly([2.4, 3.5], [8.2, 3.5], [12.1, 11.6], [15.8, 3.5], [21.6, 3.5], [13.8, 20.5], [8, 20.5], [9.55, 17.1]);
const TO = "M12 3.2a8.8 8.8 0 1 1 0 17.6a8.8 8.8 0 1 1 0-17.6zM12 8.6a3.4 3.4 0 1 0 0 6.8a3.4 3.4 0 1 0 0-6.8z";
const tile = (x, y, s, c, d) => at(x, y, s / 24, c ? `<path fill="${c}" d="${box(0, 0, 24)}"/><path fill="${INK}" fill-rule="evenodd" d="${d}"/>` : "");
const cut = (x, y, s, ink, d) => at(x, y, s / 24, `<path fill="${ink}" fill-rule="evenodd" d="${box(0, 0, 24)}${d}"/>`);
const pack = () => tile(0, 0, 24, GREEN, TV) + tile(24, 0, 12, PINK, TY) + tile(24, 12, 12, BLUE, TO);
const packMono = (ink) => cut(0, 0, 24, ink, TV) + cut(25, 0, 11.5, ink, TY) + cut(25, 12.5, 11.5, ink, TO);
const row = () => tile(0, 0, 24, GREEN, TV) + tile(24, 0, 24, PINK, TY) + tile(48, 0, 24, BLUE, TO);
const vTile = () => fill(GREEN, box(0, 0, 16)) + fill(INK, poly([1, 3], [5.5, 3], [8, 10], [10.5, 3], [15, 3], [10.5, 14], [5.5, 14]));

// D. The drawn letters, and a stop exactly one stroke (7) square.
const stop = (ink, dot) => fill(ink, V) + fill(dot, box(20, 13, 7));
const stopSmall = (ink) => fill(ink, poly([0, 2], [4, 2], [6, 9], [8, 2], [12, 2], [8, 14], [4, 14])) + fill(ORANGE, box(12, 10, 4));
const stopWord = (ink, dot) => word(ink) + fill(dot, box(WORD + 1.8, 13, 7));

const f = (w, h, body, y = 0) => ({ w, h, y, body });
export const DIRECTIONS = [
  {
    id: "a", name: "Climb", idea: "Code goes in as one black stroke and comes out as tiles, each about twice the size of the last.",
    mark: f(26, 22, climb(INK, ORANGE, BLUE, GREEN)), mono: f(26, 22, climb(INK, INK, INK, INK)),
    reversed: f(26, 22, climb(PAPER, ORANGE, BLUE, GREEN)), monoReversed: f(26, 22, climb(PAPER, PAPER, PAPER, PAPER)),
    favicon: f(16, 16, climbSmall(INK)), faviconDark: f(16, 16, climbSmall(PAPER)),
    lockup: f(76, 30.7, climbWord(INK, ORANGE, BLUE, GREEN), -0.44), lockupReversed: f(76, 30.7, climbWord(PAPER, ORANGE, BLUE, GREEN), -0.44),
    avatar: { bg: PAPER, size: 0.56, dx: 0.0, dy: 0.02 }, base: 22,
  },
  {
    id: "b", name: "Quote", idea: "A straight quotation mark, because Vyo quotes your code, leaning together into a V.",
    mark: f(28, 24, quote(INK, RED)), mono: f(28, 24, quote(INK, INK)),
    reversed: f(28, 24, quote(PAPER, RED)), monoReversed: f(28, 24, quote(PAPER, PAPER)),
    favicon: f(16, 16, quoteSmall(INK, RED)), faviconDark: f(16, 16, quoteSmall(PAPER, RED)),
    lockup: f(82.3, 33.5, quoteWord(INK, RED, INK), -0.48), lockupReversed: f(82.3, 33.5, quoteWord(PAPER, RED, PAPER), -0.48),
    avatar: { bg: PAPER, size: 0.54, dx: 0, dy: 0.03 }, base: 24,
  },
  {
    id: "c", name: "Three tiles", idea: "The name is a small poster: one big tile and two small ones, with a letter cut into each.",
    mark: f(36, 24, pack()), mono: f(36.5, 24, packMono(INK)),
    reversed: f(36, 24, pack()), monoReversed: f(36.5, 24, packMono(PAPER)),
    favicon: f(16, 16, vTile()), faviconDark: f(16, 16, vTile()),
    lockup: f(72, 24, row()), lockupReversed: f(72, 24, row()),
    avatar: { bg: GREEN, size: 0.74, dx: 0, dy: 0.02, favicon: true }, base: 24,
  },
  {
    id: "d", name: "Full stop", idea: "The name is drawn from blunt slashes, and its full stop is the first tile of the poster.",
    mark: f(27, 20, stop(INK, ORANGE)), mono: f(27, 20, stop(INK, INK)),
    reversed: f(27, 20, stop(PAPER, ORANGE)), monoReversed: f(27, 20, stop(PAPER, PAPER)),
    favicon: f(16, 16, stopSmall(INK)), faviconDark: f(16, 16, stopSmall(PAPER)),
    lockup: f(WORD + 8.8, 27.9, stopWord(INK, ORANGE), -0.4), lockupReversed: f(WORD + 8.8, 27.9, stopWord(PAPER, ORANGE), -0.4),
    avatar: { bg: INK, size: 0.56, dx: 0.02, dy: 0.0, reversed: true }, base: 20,
  },
];
export const svg = ({ w, h, y, body }, extra = "") => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${y} ${n(w)} ${h}"${extra}>${body}</svg>`;
