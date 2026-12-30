// node build.mjs   writes directions/<a-d>/*.svg, out/directions.png and out/<a-d>.png
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../.cursor/skills/vyo/tools/lib/browser.mjs";
import { DIRECTIONS, INK, PAPER, svg } from "./marks.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FONTS = path.resolve(HERE, "../../.cursor/skills/vyo/fonts");
const OUT = path.join(HERE, "out");
const b64 = (file) => fs.readFileSync(file).toString("base64");
const face = (name, file, weight) => `@font-face{font-family:"${name}";font-weight:${weight};src:url(data:font/${path.extname(file).slice(1)};base64,${b64(path.join(FONTS, file))})}`;
const CSS = `${face("Inter", "inter-500.woff2", 500)}${face("Inter D", "inter-display-600.woff2", 600)}${face("Commit", "commit-400.otf", 400)}
*{box-sizing:border-box;margin:0}body{background:${PAPER};color:${INK};font:500 24px/1.4 Inter;position:relative}
svg{display:block}.p{position:absolute}.k{background:${INK};color:${PAPER}}.c{display:flex;align-items:center;justify-content:center}h2{font:600 40px/1 "Inter D";letter-spacing:-.02em}`;

const draw = (art, { w, h }) => svg(art, w ? ` width="${w}" height="${(w * art.h) / art.w}"` : ` width="${(h * art.w) / art.h}" height="${h}"`);
const put = (x, y, w, h, body, cls = "", style = "") => `<div class="p ${cls}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px;${style}">${body}</div>`;
// Same optical size whatever the proportions: match the area, not the width.
const fit = (art, side) => ({ w: side * Math.sqrt(art.w / art.h) });
// True pixel sizes, measured on the longer side.
const icon = (d, px, dark) => (px === 16 ? draw(dark ? d.faviconDark : d.favicon, { w: 16 }) : d.id === "c" && px < 48 ? draw(d.favicon, { w: px }) : draw(dark ? d.reversed : d.mark, { w: px }));
const sizes = (d, x, base, dark) => [16, 32, 64].map((px, i) => put(x + [0, 48, 112][i], base - 64, px, 64, icon(d, px, dark), "", "display:flex;align-items:flex-end")).join("");

function overview() {
  const W = 1200, H = 1020, M = 120;
  const cells = DIRECTIONS.map((d, i) => {
    const X = (i % 2) * W + (i % 2 ? 40 : M), Y = Math.floor(i / 2) * H + 120, w = W - M - 40;
    const lock = d.id === "c" ? { h: 100 } : { w: 330 };
    return `${put(X, Y, w, 44, `<h2>${d.id.toUpperCase()}&ensp;${d.name}</h2>`)}
${put(X, Y + 58, 760, 70, d.idea, "", "color:#55534d")}
${put(X, Y + 180, w, 380, draw(d.mark, fit(d.mark, 340)), "", "display:flex;align-items:center")}
${put(X, Y + 610, 500, 200, draw(d.lockup, lock), "", "display:flex;align-items:center")}
${put(X + 540, Y + 610, 500, 200, draw(d.lockupReversed, d.id === "c" ? { h: 84 } : { w: 280 }), "k c")}
${sizes(d, X + 540, Y + 180 + (380 + draw(d.mark, fit(d.mark, 340)).match(/height="([\d.]+)"/)[1] * 1) / 2, false)}`;
  });
  return { w: 2400, h: H * 2 + 30, body: cells.join("") };
}

const grid = (art, w) => {
  // Every line is one unit; every fourth is stronger.
  const s = w / art.w, h = art.h * s, lines = [];
  const pad = 2;
  const gw = Math.ceil(art.w) + pad * 2, gh = Math.ceil(art.h) + pad * 2;
  for (let i = 0; i <= gw; i++) lines.push(`<path d="M${i - pad} ${-pad}V${gh - pad}" stroke-opacity="${(i - pad) % 4 ? 0.1 : 0.24}"/>`);
  for (let i = 0; i <= gh; i++) lines.push(`<path d="M${-pad} ${i - pad}H${gw - pad}" stroke-opacity="${(i - pad) % 4 ? 0.1 : 0.24}"/>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${gw * s}" height="${gh * s}" viewBox="${-pad} ${-pad} ${gw} ${gh}">${art.body}<g stroke="${INK}" stroke-width="${1 / s}" fill="none">${lines.join("")}</g></svg>`;
};

const POSTER = b64(path.resolve(HERE, "../2026-12-30-reads-draws/out/poster.png"));
function sheet(d) {
  const M = 60;
  // The foot of the real poster, with the old wordmark covered and this one in its place.
  const k = 560 / 2160, crop = { x: 0, y: 2700 - 370 / k, w: 2160, h: 370 / k };
  const old = { x: 1780, y: 2460, w: 340, h: 200 };
  const lw = (d.id === "c" ? 250 : 236) * k;
  const lh = (lw * d.lockup.h) / d.lockup.w;
  const baseline = ((d.base - d.lockup.y) / d.lockup.h) * lh;
  const poster = `<div style="position:relative;width:${crop.w * k}px;height:${crop.h * k}px;overflow:hidden;background:${PAPER}"><img src="data:image/png;base64,${POSTER}" style="position:absolute;width:${2160 * k}px;left:${-crop.x * k}px;top:${-crop.y * k}px">
${put((old.x - crop.x) * k, (old.y - crop.y) * k, old.w * k, old.h * k, "", "", `background:${PAPER}`)}${put((2052 - crop.x) * k - lw, (2592 - crop.y) * k - baseline, lw, lh, draw(d.lockup, { w: lw }))}</div>`;
  const tab = (dark) => `<div style="height:44px;padding:8px 8px 0;background:${dark ? "#202124" : "#dedbd2"}"><div style="height:36px;width:200px;border-radius:9px 9px 0 0;background:${dark ? "#35363a" : "#fff"};color:${dark ? "#e8e6e0" : INK};display:flex;align-items:center;gap:10px;padding:0 12px;font-size:13px">${icon(d, 16, dark)}<span>Vyo</span></div></div><div style="height:34px;background:${dark ? "#35363a" : "#fff"}"></div>`;
  const a = d.avatar;
  const art = a.favicon ? d.favicon : a.reversed ? d.reversed : d.mark;
  const avatar = (px) => `<div style="width:${px}px;height:${px}px;border-radius:50%;overflow:hidden;background:${a.bg};${a.bg === PAPER ? "background:#fff;" : ""}display:flex;align-items:center;justify-content:center;flex:none"><div style="transform:translate(${a.dx * px}px,${a.dy * px}px)">${draw(art, { w: px * a.size })}</div></div>`;
  const body = `${put(M, 56, 900, 44, `<h2>${d.id.toUpperCase()}&ensp;${d.name}</h2>`)}
${put(M, 112, 1100, 40, d.idea, "", "color:#55534d;font-size:21px")}
${put(M, 190, 560, 340, grid(d.mark, 380 * Math.min(1, Math.sqrt(d.mark.w / d.mark.h) * 0.93)), "", "display:flex;align-items:center;justify-content:flex-start")}
${put(680, 190, 420, 340, draw(d.lockup, d.id === "c" ? { h: 90 } : { w: 310 }), "c")}
${put(1140, 190, 200, 160, draw(d.mono, fit(d.mono, 80)), "c", "background:#fff")}
${put(1340, 190, 200, 160, draw(d.monoReversed, fit(d.monoReversed, 80)), "k c")}
${put(1140, 350, 400, 180, draw(d.lockupReversed, d.id === "c" ? { h: 62 } : { w: 230 }), "k c")}
${put(M, 570, 560, 370, poster, "", "overflow:hidden;outline:1px solid #d9d5c9")}
${put(680, 570, 400, 78, tab(false), "", "overflow:hidden")}
${put(680, 668, 400, 78, tab(true), "", "overflow:hidden")}
${sizes(d, 680, 900, false)}
${put(1140, 570, 400, 370, `<div style="display:flex;align-items:center;gap:24px">${avatar(150)}${avatar(64)}${avatar(32)}</div><div style="display:flex;align-items:center;gap:14px;font:400 15px/1 Commit;margin-top:52px">${d.id === "c" ? draw(d.favicon, { h: 24 }) : draw(d.mark, { h: 24 })}<span>npx -y @litterthanlit/vyo init</span></div>`, "", "background:#e6e2d6;padding:44px 36px")}`;
  return { w: 1600, h: 1000, body };
}

for (const d of DIRECTIONS) {
  const dir = path.join(HERE, "directions", d.id);
  fs.mkdirSync(dir, { recursive: true });
  const files = { mark: d.mark, lockup: d.lockup, mono: d.mono, reversed: d.reversed, "lockup-reversed": d.lockupReversed, favicon: d.favicon };
  for (const [name, art] of Object.entries(files)) {
    let out = svg(art);
    // On a dark tab the ink stroke turns to paper.
    if (name === "favicon" && d.id !== "c") out = out.replace(`<path fill="${INK}"`, `<path class="i"`).replace(/(<svg[^>]*>)/, `$1<style>.i{fill:${INK}}@media(prefers-color-scheme:dark){.i{fill:${PAPER}}}</style>`);
    if (/<text|<image|gradient/i.test(out)) throw new Error(`${d.id}/${name}: paths only`);
    fs.writeFileSync(path.join(dir, `${name}.svg`), `${out}\n`);
  }
}
fs.mkdirSync(OUT, { recursive: true });
const browser = await launchChromium();
const page = await browser.newPage();
const pages = { directions: overview(), ...Object.fromEntries(DIRECTIONS.map((d) => [d.id, sheet(d)])) };
for (const [name, { w, h, body }] of Object.entries(pages)) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<style>${CSS}body{width:${w}px;height:${h}px}</style>${body}`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
}
await browser.close();
