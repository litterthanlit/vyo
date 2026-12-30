import fs from "node:fs";
import path from "node:path";
import { SHAPES } from "./shapes.mjs";

export const PAGE = { width: 2160, height: 2700, margin: 108, foot: 2160 };
export const INK = "#0b0b0c";
export const GROUNDS = { paper: "#f3f1ea", straw: "#f3c843", pink: "#f5a9cb" };
export const COLOURS = {
  pine: "#35b47c", abyss: "#3b82f6", pink: "#f5a9cb", crimson: "#e03c4e", lilac: "#b9a5f3",
  straw: "#f3c843", cobalt: "#2350f0", bone: "#e4dcc6", mint: "#a5dfcb", paper: "#f3f1ea",
};
const HEAD = { y: 2349, size: 121.5, lead: 135 };
const FOOT = { y: 2592, caption: 26, name: 121.5 };

const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const shape = (mark, x, y, size, fill) => `<path transform="translate(${x} ${y}) scale(${size / 24})" d="${SHAPES[mark]}" fill="${fill}"/>`;

export function drawPoster({ spec, letters, tiles, cell, rows, palette, fonts }) {
  const ground = GROUNDS[spec.ground ?? "paper"];
  const X = (x) => PAGE.margin + x * cell;
  const Y = (y) => PAGE.foot - (rows - y) * cell;
  const font = (file) => fs.readFileSync(path.join(fonts, file)).toString("base64");
  const boxes = letters.filter((l) => l.inked).map((l) => `<rect x="${X(l.x)}" y="${Y(l.y)}" width="${cell}" height="${cell}"/>`).join("");
  const glyphs = letters.map((l) => {
    if (l.ch === " ") return "";
    if (l.solid) return shape(l.ch, X(l.x), Y(l.y), cell, l.tint === null ? ground : palette[Math.floor(l.tint * palette.length)]);
    return `<text x="${X(l.x) + cell / 2}" y="${Y(l.y) + cell * 0.68}" fill="${l.inked ? ground : INK}">${esc(l.ch)}</text>`;
  }).join("");
  const art = tiles.map((t) => `<g><title>${esc(t.file)}, ${t.lines} lines</title><rect x="${X(t.x)}" y="${Y(t.y)}" width="${t.s * cell}" height="${t.s * cell}" fill="${t.colour}" shape-rendering="crispEdges"/>${shape(t.mark, X(t.x), Y(t.y), t.s * cell, INK)}</g>`).join("");
  const head = spec.headline.map((line, i) => `<text class="head type" x="${PAGE.margin}" y="${HEAD.y + i * HEAD.lead}" font-size="${HEAD.size}">${esc(line)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PAGE.width} ${PAGE.height}" width="${PAGE.width}" height="${PAGE.height}">
<title>${esc(`${spec.name}. ${spec.headline.join(" ")}`)}</title>
<style>@font-face{font-family:"Vyo Display";font-weight:600;src:url(data:font/woff2;base64,${font("inter-display-600.woff2")}) format("woff2")}
@font-face{font-family:"Vyo Mono";src:url(data:font/otf;base64,${font("commit-400.otf")}) format("opentype")}
.head{font-family:"Vyo Display";font-weight:600;letter-spacing:-.022em}.mono{font-family:"Vyo Mono";font-variant-ligatures:none}</style>
<rect width="${PAGE.width}" height="${PAGE.height}" fill="${ground}"/>
<g fill="${INK}" shape-rendering="crispEdges">${boxes}</g><g class="mono" font-size="${cell * 0.56}" text-anchor="middle">${glyphs}</g>
${art}
<g fill="${INK}">${head}<text class="mono type" x="${PAGE.margin}" y="${FOOT.y}" font-size="${FOOT.caption}">${esc(spec.caption)}</text><text class="head type" x="${PAGE.width - PAGE.margin}" y="${FOOT.y}" font-size="${FOOT.name}" text-anchor="end">${esc(spec.name)}</text></g>
</svg>`;
}
