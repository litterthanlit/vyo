// Copied from reads-draws, with ' - and % added. Vyo's punctuation, cut as solid shapes. Every shape sits on a 24-unit tile,
// 17 units tall or wide, with a 5-unit stroke, square cuts and one corner radius family.
const bar = (x, y, w, h) => `M${x} ${y}h${w}v${h}h${-w}z`;
const spun = (deg) => {
  const [c, s] = [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
  const at = (x, y) => `${(12 + x * c - y * s).toFixed(3)} ${(12 + x * s + y * c).toFixed(3)}`;
  return `M${at(-2.5, -8.5)}L${at(2.5, -8.5)}L${at(2.5, 8.5)}L${at(-2.5, 8.5)}z`;
};

const LEFT = {
  "(": "M18.5 3.5H14.5A8.5 8.5 0 0 0 14.5 20.5H18.5V15.5H14.5A3.5 3.5 0 0 1 14.5 8.5H18.5z",
  "[": "M6 3.5H18V8.5H11V15.5H18V20.5H6z",
  "{": "M19 3.5H14.5A5 5 0 0 0 9.5 8.5V9.5H5V14.5H9.5V15.5A5 5 0 0 0 14.5 20.5H19V15.5H14.5V8.5H19z",
  "<": "M4 12L12.5 3.5H19.5L11 12L19.5 20.5H12.5z",
  "/": "M13.4 3.5H19L10.6 20.5H5z",
};
const mirror = (d) => {
  // Absolute commands only: flip x, and flip each arc's sweep.
  let out = "";
  for (const [, cmd, args] of d.matchAll(/([MLHVAz])([^MLHVAz]*)/g)) {
    const n = args.trim().split(/\s+/).filter(Boolean).map(Number);
    if (cmd === "H") n[0] = 24 - n[0];
    if (cmd === "M" || cmd === "L") n[0] = 24 - n[0];
    if (cmd === "A") [n[4], n[5]] = [1 - n[4], 24 - n[5]];
    out += cmd + n.join(" ");
  }
  return out;
};

export const SHAPES = {
  ...LEFT,
  ")": mirror(LEFT["("]),
  "]": mirror(LEFT["["]),
  "}": mirror(LEFT["{"]),
  ">": mirror(LEFT["<"]),
  "\\": mirror(LEFT["/"]),
  "=": bar(3.5, 5.25, 17, 5) + bar(3.5, 13.75, 17, 5),
  "+": bar(9.5, 3.5, 5, 17) + bar(3.5, 9.5, 17, 5),
  "*": spun(0) + spun(60) + spun(120),
  "#": bar(5.4, 3, 4.6, 18) + bar(14, 3, 4.6, 18) + bar(3, 5.4, 18, 4.6) + bar(3, 14, 18, 4.6),
  "|": bar(9.5, 3.5, 5, 17),
  ":": bar(8.5, 3.5, 7, 7) + bar(8.5, 13.5, 7, 7),
  ";": `${bar(8.5, 3.5, 7, 7)}M8.5 13.5H15.5A7 7 0 0 1 8.5 20.5z`,
  ",": "M6 6H18A12 12 0 0 1 6 18z",
  "!": `M8 3.5H16L14.5 13.5H9.5z${bar(9.5, 15.5, 5, 5)}`,
  "?": `M5.5 3H13A6 6 0 0 1 14.5 14.81V15H9.5V10H13A1 1 0 0 0 13 8H5.5z${bar(9.5, 16.6, 5, 4.6)}`,
  "\"": "M4 4.5H11L9.5 19.5H5.5zM13 4.5H20L18.5 19.5H14.5z",
  "'": "M8 3.5H16L14.4 20.5H9.6z",
  "-": bar(3.5, 9, 17, 6),
  "%": `${bar(3.5, 3.5, 6.5, 6.5)}${bar(14, 14, 6.5, 6.5)}M14.6 3.5H20L9.4 20.5H4z`,
  "`": "M5 5H12.5L19 19H11.5z",
  "^": "M12 4L20.5 12.5V19.5L12 11L3.5 19.5V12.5z",
};
