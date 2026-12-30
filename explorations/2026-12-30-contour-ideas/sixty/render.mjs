// Redis: "Give a key sixty seconds to live."
// A key, and sixty contour lines leaving it. One line per second: line k starts exactly
// (k - 1) * PITCH from the key's edge. Every ten seconds the lines get thinner.
// After the sixtieth there is nothing.
//
//   node render.mjs     writes out/sixty.svg and out/sixty.png, and checks the drawing
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SKILL = join(HERE, '../../../.cursor/skills/vyo');
const { chromium } = createRequire(join(SKILL, 'package.json'))('playwright');

const W = 840, H = 1190, M = 40;
const RED = '#ff5030', INK = '#0a0a0a', PAPER = '#f7f2e8';
const SECONDS = 60, PITCH = 10;
const DECADES = [0.88, 0.71, 0.54, 0.37, 0.22, 0.1]; // line weight / PITCH, ten lines each

// The key: a round bow, and four rectangles [x0, y0, x1, y1].
const BOW = { x: M + 138, y: 1000, R: 138, r: 65 };
const SHAFT = [BOW.x + 100, BOW.y - 29, W - M, BOW.y + 29];
const TOOTH_1 = [598, SHAFT[3], 658, BOW.y + 112];
const TOOTH_2 = [712, SHAFT[3], W - M, BOW.y + 138];
const BRIDGE = [598, SHAFT[3], W - M, BOW.y + 56];

const neck = BOW.x + Math.sqrt(BOW.R ** 2 - 29 ** 2);
const KEY = `M${neck} ${SHAFT[1]}H${SHAFT[2]}V${TOOTH_2[3]}H${TOOTH_2[0]}V${BRIDGE[3]}H${TOOTH_1[2]}V${TOOTH_1[3]}`
  + `H${TOOTH_1[0]}V${SHAFT[3]}H${neck}A${BOW.R} ${BOW.R} 0 1 1 ${neck} ${SHAFT[1]}Z`
  + `M${BOW.x - BOW.r} ${BOW.y}a${BOW.r} ${BOW.r} 0 1 0 ${2 * BOW.r} 0a${BOW.r} ${BOW.r} 0 1 0 ${-2 * BOW.r} 0Z`;

const lines = Array.from({ length: SECONDS }, (_, i) => {
  const near = i * PITCH;
  return { near, far: near + PITCH * DECADES[Math.floor(i / 10)] };
});

// A round-joined stroke of width 2d reaches every point within d of the outline, so its
// edge IS the true offset at d: exact curves, no sampling. Painted from the outside in.
const reach = (d, colour) => (d > 0 ? `<use href="#key" fill="none" stroke="${colour}" stroke-width="${+(2 * d).toFixed(3)}"/>` : '');
const rings = [...lines].reverse().map((l) => reach(l.far, INK) + reach(l.near, RED)).join('\n');

// The line that closes the hole meets itself at the centre; Chromium leaves a red speck there.
const last = lines.find((l) => l.far >= BOW.r);
const centre = `<circle cx="${BOW.x}" cy="${BOW.y}" r="${(BOW.r - last.near) / 2}" fill="${INK}"/>`;

const text = (x, y, size, family, spacing, words, anchor = 'start') =>
  `<text x="${x}" y="${y}" font-family="${family}" font-size="${size}" letter-spacing="${(size * spacing).toFixed(2)}" text-anchor="${anchor}">${words}</text>`;

const font = (family, file) =>
  `@font-face{font-family:${family};src:url(data:font/woff2;base64,${readFileSync(join(SKILL, 'fonts', file)).toString('base64')})}`;

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<style>${font('Black', 'inter-display-900.woff2')}${font('Semi', 'inter-display-600.woff2')}</style>
<defs><path id="key" d="${KEY}" stroke-linejoin="round" fill-rule="evenodd"/></defs>
<rect width="${W}" height="${H}" fill="${RED}"/>
${rings}
${centre}
<use href="#key" fill="${PAPER}"/>
<g fill="${INK}">
${text(M - 2, 118, 106.6, 'Black', -0.0215, 'Give a key sixty')}
${text(M - 1.5, 215, 106.6, 'Black', -0.0215, 'seconds to live.')}
${text(W - M, 290, 44, 'Semi', -0.03, 'Redis', 'end')}
${text(W - M, 321, 22, 'Semi', -0.012, 'Sixty lines, one per second.', 'end')}
</g>
</svg>`;

mkdirSync(join(HERE, 'out'), { recursive: true });
writeFileSync(join(HERE, 'out/sixty.svg'), svg);
const browser = await chromium.launch({ executablePath: process.env.VYO_CHROMIUM || '/opt/pw-browsers/chromium' });
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 2 });
await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
await page.evaluate(() => document.fonts.ready);
const png = await page.screenshot({ path: join(HERE, 'out/sixty.png') });

// The check: measure the printed pixels against a distance field worked out separately.
const report = await page.evaluate(async ({ src, W, H, BOW, RECTS, lines, PITCH }) => {
  const box = [...document.querySelectorAll('text')].map((t) => t.getBBox());
  const img = new Image(); img.src = src; await img.decode();
  const c = Object.assign(document.createElement('canvas'), { width: W * 2, height: H * 2 });
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const px = g.getImageData(0, 0, W * 2, H * 2).data;
  const red = (x, y) => px[(y * W * 2 + x) * 4];
  const distance = (x, y) => Math.min(
    Math.max(0, Math.abs(Math.hypot(x - BOW.x, y - BOW.y) - (BOW.R + BOW.r) / 2) - (BOW.R - BOW.r) / 2),
    ...RECTS.map(([a, b, d, e]) => Math.hypot(Math.max(a - x, 0, x - d), Math.max(b - y, 0, y - e))));
  const seen = lines.map(() => 0); let tested = 0, right = 0;
  for (let j = 0; j < H * 2; j++) for (let i = 0; i < W * 2; i++) {
    const x = (i + 0.5) / 2, y = (j + 0.5) / 2, d = distance(x, y);
    if (d === 0 || box.some((b) => x > b.x && x < b.x + b.width && y > b.y && y < b.y + b.height)) continue;
    const k = Math.floor(d / PITCH), l = lines[k];
    const edge = Math.min(d % PITCH, PITCH - (d % PITCH), l ? Math.abs(d - l.far) : 99);
    if (edge < 0.45) continue; // antialiased edge
    const ink = Boolean(l && d < l.far); tested++;
    if (ink === red(i, j) < 128) right++;
    if (ink && red(i, j) < 128) seen[k]++;
  }
  // Walk straight up from the top of the bow, counting lines.
  let count = 0, dark = false;
  for (let j = (BOW.y - BOW.R) * 2 - 1; j > (BOW.y - BOW.R - 60 * PITCH - 4) * 2; j--) {
    const now = red(BOW.x * 2, j) < 200; if (now && !dark) count++; dark = now;
  }
  return { count, agree: right / tested, fewest: Math.min(...seen), seen: seen.filter(Boolean).length, box: box.map((b) => [b.x, b.y, b.x + b.width, b.y + b.height].map(Math.round)) };
}, { src: `data:image/png;base64,${png.toString('base64')}`, W, H, BOW, RECTS: [SHAFT, TOOTH_1, TOOTH_2, BRIDGE], lines, PITCH });
await browser.close();
console.log(report);
if (report.count !== SECONDS || report.agree < 0.999) throw new Error('The poster does not show sixty true offsets.');
