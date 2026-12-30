// node render.mjs [name ...]   draws specs/<name>.json with data/<name>.json into out/
// node render.mjs --series     also sets the five beside the V poster
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../../.cursor/skills/vyo/tools/lib/browser.mjs";
import { checkType } from "./engine/checks.mjs";
import { compose } from "./engine/index.mjs";
import { PAGE } from "./engine/svg.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const at = (...p) => path.join(HERE, ...p);
const json = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
const SERIES = ["leaflet", "nodemailer", "passlib", "tone", "express"];
const args = process.argv.slice(2);
const series = args.includes("--series");
const names = args.filter((a) => !a.startsWith("--"));
if (!names.length) names.push(...SERIES);

fs.mkdirSync(at("out"), { recursive: true });
const browser = await launchChromium();
try {
  const page = await browser.newPage({ viewport: { width: PAGE.width, height: PAGE.height } });
  const show = async (body) => {
    await page.setContent(`<!doctype html><meta charset="utf-8"><style>body{margin:0}svg,img{display:block}</style>${body}`);
    await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  };
  for (const name of names) {
    const art = compose(json(at("specs", `${name}.json`)), json(at("data", `${name}.json`)), at("../../.cursor/skills/vyo/fonts"));
    await show(art.svg);
    const boxes = await page.evaluate(() => [...document.querySelectorAll(".type")].map((el) => { const b = el.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }));
    checkType(boxes, art.cells, art.cell, art.rows);
    fs.writeFileSync(at("out", `${name}.svg`), `${art.svg}\n`);
    await page.screenshot({ path: at("out", `${name}.png`) });
    console.log(`${name}: ${art.note}`);
  }
  if (series) {
    const files = [at("../2026-12-30-reads-draws/out/poster.png"), ...SERIES.map((n) => at("out", `${n}.png`))];
    const [w, h, gap] = [720, 900, 60];
    await page.setViewportSize({ width: files.length * (w + gap) + gap, height: h + 2 * gap });
    await show(`<div style="display:flex;gap:${gap}px;padding:${gap}px;background:#cfccc4">${files.map((f) => `<img width="${w}" height="${h}" src="data:image/png;base64,${fs.readFileSync(f).toString("base64")}">`).join("")}</div>`);
    await page.screenshot({ path: at("out", "series.png") });
  }
} finally {
  await browser.close();
}
