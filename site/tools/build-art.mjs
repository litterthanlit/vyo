// Draws every picture on the page from the two poster explorations:
//   assets/img/v-wide.svg, v-tall.svg   the hero, with its entrance as CSS inside the SVG
//   assets/img/tiles-<name>-<w>.webp    the six posters
//   assets/og.jpg                       the share image
//   the inline poster crop between <!-- reader:start --> and <!-- reader:end --> in index.html
// Usage: node site/tools/build-art.mjs   (needs npm install in .cursor/skills/vyo, and VYO_CHROMIUM if Playwright has no browser)
// The logo in the Vyo poster and og.jpg comes from the #logo-lockup symbol in index.html. Files in assets/img are
// cached for a year, so give a changed picture a new name. commit-mono-glyphs.json holds the outlines of
// Commit Mono 400 (SIL OFL 1.1), 100 units per em, so the hero needs no font.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../.cursor/skills/vyo/tools/lib/browser.mjs";

const root = fileURLToPath(new URL("../..", import.meta.url));
const site = root + "site/";
const read = (p) => readFileSync(root + p, "utf8");
const V = "explorations/2026-12-30-reads-draws/out/";
const T = "explorations/2026-12-30-tile-posters/out/";
const GLYPHS = JSON.parse(read("site/tools/commit-mono-glyphs.json"));
const PAPER = "#f3f1ea", INK = "#0b0b0c";
const WIDTHS = [640, 1120, 1600];
const n = (v) => +(+v).toFixed(2);
const unesc = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

let index = read("site/index.html");
const [, lockupBox, lockup] = index.match(/<symbol id="logo-lockup" viewBox="([^"]+)">([\s\S]*?)<\/symbol>/);

/** The parts of a poster SVG, in its own units. */
function parts(svg) {
  const art = svg.slice(svg.indexOf('<g fill="#0b0b0c" shape-rendering'));
  const split = art.indexOf('<g class="mono"');
  const first = art.indexOf("<g><title>");
  const boxes = [...art.slice(0, split).matchAll(/<rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)"/g)].map((m) => ({ x: +m[1], y: +m[2] }));
  const mono = art.slice(split, first);
  const cell = +mono.match(/font-size="([\d.]+)"/)[1] / 0.56;
  const letters = [...mono.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" fill="([^"]+)">([^<]+)<\/text>/g)].map((m) => ({ x: +m[1], y: +m[2], fill: m[3], ch: unesc(m[4]) }));
  const marks = [...mono.matchAll(/<path transform="translate\(([-\d.]+) ([-\d.]+)\) scale\(([\d.]+)\)" d="([^"]+)" fill="([^"]+)"/g)].map((m) => ({ x: +m[1], y: +m[2], k: +m[3], d: m[4], fill: m[5] }));
  const tiles = [...art.matchAll(/<g><title>([^<]+), (\d+) lines<\/title><rect x="([-\d.]+)" y="([-\d.]+)" width="([\d.]+)"[^>]* fill="([^"]+)"[^>]*\/><path [^>]*? d="([^"]+)"/g)]
    .map((m) => ({ file: unesc(m[1]), lines: +m[2], x: +m[3], y: +m[4], size: +m[5], fill: m[6], d: m[7] }));
  return { cell, boxes, letters, marks, tiles };
}
/** Black cells as one path, joined into runs along each row. */
function runs(boxes, cell) {
  const cells = [...boxes].sort((a, b) => a.y - b.y || a.x - b.x);
  let d = "", run = null;
  const flush = () => run && (d += `M${n(run.x)} ${n(run.y)}h${n(run.w)}v${n(cell)}h${n(-run.w)}z`);
  for (const c of cells) {
    if (run && c.y === run.y && Math.abs(c.x - run.x - run.w) < 0.01) run.w += cell;
    else { flush(); run = { ...c, w: cell }; }
  }
  flush();
  return d;
}
/** Shared shapes become symbols, so each tile is one short line. */
function shapes() {
  const seen = new Map();
  return {
    use: (d, x, y, k, fill) => {
      if (!seen.has(d)) seen.set(d, `m${seen.size}`);
      return `<use href="#${seen.get(d)}" transform="translate(${n(x)} ${n(y)})scale(${+k.toFixed(5)})"${fill ? ` fill="${fill}"` : ""}/>`;
    },
    defs: () => [...seen].map(([d, id]) => `<path id="${id}" d="${d}"/>`).join(""),
  };
}

/** The V alone. Paper covers slide off the text row by row, then the tiles rise from the foot. */
function hero(file, box) {
  const { cell, boxes, letters, marks, tiles } = parts(read(V + file));
  const [vx, vy, vw, vh] = box;
  const s = shapes();
  const ids = new Map(Object.keys(GLYPHS).map((ch, i) => [ch, `g${i}`]));
  const k = (cell * 0.56) / 100;
  const text = letters.map((l) => `<use href="#${ids.get(l.ch)}" transform="translate(${n(l.x)} ${n(l.y)})scale(${+k.toFixed(4)})"${l.fill === PAPER ? "" : ` fill="${l.fill}"`}/>`).join("");
  const solid = marks.map((m) => s.use(m.d, m.x, m.y, m.k, m.fill)).join("");
  const rowOf = (y) => Math.floor(y / cell + 0.01);
  const rows = new Map();
  const reach = (y, x0, x1) => { const r = rows.get(y) ?? [1e9, -1e9]; rows.set(y, [Math.min(r[0], x0), Math.max(r[1], x1)]); };
  boxes.forEach((b) => reach(rowOf(b.y), b.x, b.x + cell));
  letters.forEach((l) => reach(rowOf(l.y), l.x - cell / 2, l.x + cell / 2));
  marks.forEach((m) => reach(rowOf(m.y), m.x, m.x + cell));
  const last = Math.max(...rows.keys());
  const covers = [...rows].map(([row, [a, b]]) =>
    `<rect x="${n(a - 1)}" y="${n(row * cell - 0.5)}" width="${n(b - a + 2)}" height="${n(cell + 1)}" style="animation-delay:${Math.round((row / last) * 620)}ms"/>`).join("");
  const art = tiles.map((t) => {
    const up = 1 - (t.y + t.size) / (vy + vh);
    return `<g style="animation-delay:${Math.round(560 + up * 820)}ms"><path fill="${t.fill}" d="M${t.x} ${t.y}h${t.size}v${t.size}h${-t.size}z"/>${s.use(t.d, t.x, t.y, t.size / 24)}</g>`;
  }).join("");
  // `v-wide.svg#still` is the finished picture with no motion, for prefers-reduced-motion.
  const css = `.c rect{fill:${PAPER};transform-box:fill-box;transform-origin:100% 50%;transform:scaleX(0);animation:c .24s steps(10) backwards}`
    + `.t g{animation:t .46s cubic-bezier(.16,.84,.3,1) backwards}`
    + `@keyframes c{from{transform:scaleX(1)}}@keyframes t{from{opacity:0;transform:translateY(${n(cell * 2.5)}px)}30%{opacity:1}}`
    + `#still:target *{animation:none}@media(prefers-reduced-motion:reduce){*{animation:none!important}}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" id="still" viewBox="${box.join(" ")}" width="${vw}" height="${vh}"><style>${css}</style>`
    + `<defs>${s.defs()}${[...ids].map(([ch, id]) => `<path id="${id}" d="${GLYPHS[ch]}"/>`).join("")}</defs>`
    + `<path fill="${INK}" shape-rendering="crispEdges" d="${runs(boxes, cell)}"/><g fill="${PAPER}">${text}</g>${solid}<g class="c">${covers}</g><g class="t" fill="${INK}" shape-rendering="crispEdges">${art.replace(/<use /g, '<use shape-rendering="auto" ')}</g></svg>\n`;
}

/** A crop of the Leaflet poster, live in the page so each rule can light up what it is about. */
function reader() {
  const { cell, boxes, letters, marks, tiles } = parts(read(T + "leaflet.svg"));
  const [x0, y0, wide, tall] = [4, 10, 17, 16];
  const s = shapes();
  const inside = (x, y, w = 1) => x / cell + w > x0 && x / cell < x0 + wide && y / cell + w > y0 && y / cell < y0 + tall;
  const u = (v, o) => n(v / cell - o);
  const RULES = {
    text: () => false,
    file: (t) => t.file === "src/map/Map.js",
    size: (t) => ["src/map/Map.js", "src/geo/crs/CRS.js"].includes(t.file),
    colour: (t) => /^src\/layer\/[^/]+$/.test(t.file),
    shape: (t) => t.file === "src/layer/vector/Canvas.js",
  };
  const shown = tiles.filter((t) => inside(t.x, t.y, t.size / cell));
  for (const rule of Object.keys(RULES).slice(1)) if (!shown.some(RULES[rule])) throw new Error(`no tile for "${rule}" in the crop`);
  const black = boxes.filter((b) => inside(b.x, b.y)).map((b) => ({ x: u(b.x, x0), y: u(b.y, y0) }));
  const text = letters.filter((l) => inside(l.x - cell / 2, l.y - cell * 0.68)).map((l) => `<text x="${u(l.x, x0)}" y="${u(l.y, y0)}">${l.ch.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</text>`).join("");
  const solid = marks.filter((m) => inside(m.x, m.y)).map((m) => s.use(m.d, u(m.x, x0), u(m.y, y0), 1 / 24, m.fill)).join("");
  const art = shown.map((t) => {
    const rules = Object.keys(RULES).filter((r) => RULES[r](t));
    const w = n(t.size / cell);
    return `<g class="${["t", ...rules].join(" ")}"><title>${t.file}, ${t.lines.toLocaleString("en")} lines</title><path fill="${t.fill}" d="M${u(t.x, x0)} ${u(t.y, y0)}h${w}v${w}h${-w}z"/>${s.use(t.d, u(t.x, x0), u(t.y, y0), w / 24)}</g>`;
  }).join("\n");
  const pins = [["text", 2.4, 14.5], ["file", 4.75, 5.75], ["size", 1.4, 10.5], ["colour", 2.75, 3.25], ["shape", 10.25, 0.75]]
    .map(([rule, x, y], i) => `<g class="pin ${rule}"><circle cx="${x}" cy="${y}" r=".42"/><text x="${x}" y="${y + 0.17}">${i + 1}</text></g>`).join("");
  return `<svg class="crop" viewBox="0 0 ${wide} ${tall}" role="img" aria-labelledby="crop-name">
<title id="crop-name">Part of the Leaflet poster, enlarged. Colour tiles above, source code in white on black below, with five numbered points explained beside it.</title>
<defs>${s.defs()}</defs>
<g class="text"><path shape-rendering="crispEdges" d="${runs(black, 1)}"/><g class="code">${text}</g>${solid}</g>
${art}
${pins}
</svg>`;
}

const browser = await launchChromium();
try {
  const page = await browser.newPage();
  const shoot = async (body, width, height, type, quality) => {
    await page.setViewportSize({ width, height });
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>html,body{margin:0;background:${PAPER}}svg{display:block}</style>${body}`);
    await page.evaluate(() => document.fonts.ready);
    if (type === "jpeg") return page.screenshot({ type, quality });
    const png = (await page.screenshot()).toString("base64");
    const url = await page.evaluate(async ([src, q]) => {
      const img = new Image();
      img.src = `data:image/png;base64,${src}`;
      await img.decode();
      const c = document.createElement("canvas");
      [c.width, c.height] = [img.width, img.height];
      c.getContext("2d").drawImage(img, 0, 0);
      // Flat colour: whichever of near-lossless and lossless is smaller.
      const made = [q, 1].map((v) => c.toDataURL("image/webp", v));
      return made[0].length < made[1].length ? made[0] : made[1];
    }, [png, quality]);
    return Buffer.from(url.split(",")[1], "base64");
  };

  writeFileSync(site + "assets/img/v-wide.svg", hero("wide.svg", [624, 0, 1677, 1131]));
  writeFileSync(site + "assets/img/v-tall.svg", hero("poster.svg", [108, 0, 1944, 2160]));

  const [bx, by, bw, bh] = lockupBox.split(" ").map(Number);
  const logo = (x, y, w) => `<svg x="${x}" y="${y}" width="${w}" height="${(w * bh) / bw}" viewBox="${lockupBox}" color="${INK}">${lockup}</svg>`;
  const posters = Object.fromEntries(["leaflet", "nodemailer", "passlib", "tone", "express"].map((p) => [p, read(`${T}${p}.svg`)]));
  // Right edge on the margin, letters standing on the caption's baseline (22 units down in the lockup).
  const w = 252, k = w / bw;
  posters.vyo = read(V + "poster.svg").replace(/<g id="word">[\s\S]*?<\/g>/, logo(2052 - w, 2592 - (22 - by) * k, w));
  for (const [name, svg] of Object.entries(posters)) {
    for (const width of WIDTHS) {
      const height = (width * 5) / 4;
      const sized = svg.replace(/width="2160" height="2700"/, `width="${width}" height="${height}"`);
      const out = await shoot(sized, width, height, "webp", 0.92);
      writeFileSync(`${site}assets/img/tiles-${name}-${width}.webp`, out);
      console.log(`tiles-${name}-${width}.webp ${(out.length / 1024).toFixed(0)} KB`);
    }
  }

  const face = `@font-face{font-family:D;src:url(data:font/woff2;base64,${readFileSync(site + "assets/fonts/inter-display-600.woff2").toString("base64")})}`;
  const og = `<style>${face}body{position:relative;width:1200px;height:630px;overflow:hidden}body>*{position:absolute}h1{left:56px;bottom:50px;margin:0;font:58px/64px D;letter-spacing:-.022em;color:${INK}}</style>`
    + `<div style="left:296px;top:0">${hero("wide.svg", [624, 0, 1677, 1131]).replace(/<style>.*?<\/style>/, "<style>.c{display:none}</style>").replace('width="1677" height="1131"', 'width="872" height="588"')}</div>`
    + `<svg style="left:56px;top:52px" width="150" height="${(150 * bh) / bw}">${logo(0, 0, 150)}</svg><h1>Reads the repo.<br>Draws the poster.</h1>`;
  writeFileSync(site + "assets/og.jpg", await shoot(og, 1200, 630, "jpeg", 90));
} finally {
  await browser.close();
}
index = index.replace(/(<!-- reader:start[^>]*-->)[\s\S]*?(<!-- reader:end -->)/, (_, a, b) => `${a}\n${reader()}\n${b}`);
writeFileSync(site + "index.html", index);
