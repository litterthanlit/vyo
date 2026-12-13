// Run from the checkout with node tools/test/luminous.bench.mjs.
// Compare CPU time and pixels on the same Chromium build. No CI timing thresholds.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { launchChromium } from "../lib/browser.mjs";
import { LUMINOUS_PALETTE_DEFS } from "../lib/luminous-render.mjs";
import { SHEET } from "../lib/geometry.mjs";
import { buildPage } from "../lib/render.mjs";

const read = (name) => JSON.parse(readFileSync(new URL("../../../../../docs/express/express-" + name + ".json", import.meta.url)));
const facts = read("facts");
const drawing = read("optics");
const prints = { optics: "crimson", obsidian: "abyss", alabaster: "vermilion", riso: "cobalt", contour: "pine" };

async function measure(browser, html) {
  const page = await browser.newPage({ viewport: SHEET });
  try {
    const session = await page.context().newCDPSession(page);
    await session.send("Performance.enable", { timeDomain: "threadTicks" });
    const cpu = async () => (await session.send("Performance.getMetrics")).metrics.find((m) => m.name === "TaskDuration").value;
    const start = await cpu();
    await page.setContent(html);
    await page.waitForFunction(() => window.__vyoLuminousDone);
    const ms = Math.round((await cpu() - start) * 1000);
    const error = await page.evaluate(() => window.__vyoLuminousError);
    if (error) throw new Error(error);
    const png = await page.locator(".sheet").screenshot();
    return { ms, hash: createHash("sha256").update(png).digest("hex") };
  } finally {
    await page.close();
  }
}

const browser = await launchChromium();
try {
  for (const [style, palette] of Object.entries(prints)) {
    const spec = structuredClone(drawing);
    const { mode, colorWord } = LUMINOUS_PALETTE_DEFS[palette];
    spec.figure.texts[0].text = colorWord + " marks the matching route";
    const theme = mode === "light" ? "alabaster" : "obsidian";
    const html = buildPage({ ...spec, style, palette, theme }, facts);
    const runs = [];
    for (let i = 0; i < 3; i++) runs.push(await measure(browser, html));
    if (runs.some((r) => r.hash !== runs[0].hash)) throw new Error(style + " changed between renders");
    const median = runs.map((r) => r.ms).sort((a, b) => a - b)[1];
    console.log(style, median, "ms renderer CPU", runs[0].hash);
  }
} finally {
  await browser.close();
}
