import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launchChromium } from "../lib/browser.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ENGINE = path.join(HERE, "../lib/luminous/contour-motion.js");
const approved = JSON.parse(fs.readFileSync(path.join(HERE, "fixtures/contour-approved.json"), "utf8"));
const poster = name => JSON.parse(fs.readFileSync(path.join(HERE, `../../collage/${name}.json`), "utf8")).figure.regions[0].subject.svg;
const svg = (body, attributes = 'viewBox="0 0 800 300"') => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" ${attributes}>${body}</svg>`;
const BLUE = "#2f8cff", RED = "#ff2040";

let browser, page;
const traced = new Map();
before(async () => {
  browser = await launchChromium();
  page = await browser.newPage();
  await page.setContent("<!doctype html><body>");
  await page.addScriptTag({ path: ENGINE });
});
after(() => browser?.close());

const trace = (text, again) => {
  if (again || !traced.has(text)) traced.set(text, page.evaluate(async s => {
    const start = performance.now(), drawing = await window.__vyoContour.lines(s);
    return { drawing, ms: performance.now() - start };
  }, text));
  return traced.get(text).then(r => r.drawing);
};
const seconds = async text => { await trace(text); return (await traced.get(text)).ms / 1000; };
const outlines = (d, hot) => d.lines.filter(l => l.face >= 0 && l.i === 0 && (hot === undefined || l.hot === hot));
const halo = d => d.lines.filter(l => l.face < 0);
const points = lines => lines.flatMap(l => l.pts);
const box = lines => {
  const pts = points(lines), x = pts.map(p => p[0]), y = pts.map(p => p[1]);
  return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)];
};
const close = (actual, expected, by, what) => actual.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) <= by, `${what}: ${actual} is not ${expected}`));
// deepEqual would write out a diff of tens of thousands of points, and take gigabytes to do it.
function sameLines(a, b, what) {
  const [p, q] = [a, b].map(d => d.lines.map(l => JSON.stringify(l.pts))), odd = p.findIndex((line, i) => line !== q[i]);
  assert.ok(odd < 0 && p.length === q.length, `${what}: ${p.length} lines against ${q.length}, line ${odd} is the first to differ`);
}
function gap([x, y], lines) {
  let best = Infinity;
  for (const { pts } of lines) for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], ex = pts[i][0] - ax, ey = pts[i][1] - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / (ex * ex + ey * ey || 1)));
    best = Math.min(best, Math.hypot(x - ax - t * ex, y - ay - t * ey));
  }
  return best;
}

test("a hostile drawing asks for nothing, runs nothing and still shows its harmless shapes", async t => {
  const asked = [];
  const server = http.createServer((request, response) => {
    asked.push(request.url);
    response.end(request.url === "/" ? "<!doctype html><body>" : "");
  }).listen(0, "127.0.0.1");
  await new Promise(done => server.on("listening", done));
  const own = await browser.newPage(), away = `127.0.0.1:${server.address().port}`;
  t.after(() => { own.close(); server.closeAllConnections(); server.close(); });
  await own.goto(`http://${away}/`);
  await own.addScriptTag({ path: ENGINE });
  own.on("request", request => { if (!request.url().startsWith("data:")) asked.push(request.url()); });
  asked.length = 0;
  const found = await own.evaluate(async text => {
    const added = [], watch = new MutationObserver(all => all.forEach(m => m.addedNodes.forEach(n => added.push(n))));
    watch.observe(document, { childList: true, subtree: true });
    const attach = Element.prototype.attachShadow;
    let names;
    Element.prototype.attachShadow = function (how) {
      const root = attach.call(this, how), append = root.append.bind(root);
      root.append = (...nodes) => { names = nodes.flatMap(n => [n, ...n.querySelectorAll("*")]).flatMap(n => [n.localName, ...Array.from(n.attributes, a => a.name)]); append(...nodes); };
      return root;
    };
    const drawing = await window.__vyoContour.lines(text);
    await new Promise(done => setTimeout(done, 500));
    return { ran: window.ran ?? null, names, shown: getComputedStyle(document.body).display, left: document.body.childNodes.length, cool: drawing.faces.filter(f => !f.hot).length, hot: drawing.faces.filter(f => f.hot).length };
  }, svg(`
    <style>@import "//${away}/import"; @import url(http://${away}/import-url); @font-face{font-family:x;src:url(//${away}/font)}
      .a{fill:${BLUE};background:url(//${away}/background);cursor:url(//${away}/cursor),auto} body{display:none!important} .b{fill:u\\72l(//${away}/escaped)}</style>
    <script>window.ran = "script"</script><script href="//${away}/script"/>
    <foreignObject width="90" height="90"><iframe xmlns="http://www.w3.org/1999/xhtml" src="//${away}/iframe" onload="window.ran = 'iframe'"/><img xmlns="http://www.w3.org/1999/xhtml" src="//${away}/img" onerror="window.ran = 'img'"/></foreignObject>
    <image href="//${away}/image" width="9" height="9"/><image xlink:href="http://${away}/xlink" width="9" height="9"/>
    <filter id="f"><feImage href="//${away}/feimage"/></filter>
    <use href="//${away}/use.svg#a"/><use xlink:href="&#104;ttp://${away}/use-entity.svg#a"/>
    <a href="javascript:window.ran='link'"><circle r="5"/></a><animate attributeName="href" to="//${away}/animate"/>
    <rect class="a" x="60" y="60" width="300" height="180" onclick="window.ran = 'click'"/>
    <circle cx="600" cy="150" r="90" fill="${RED}" filter="ur&#108;(//${away}/filter#f)" style="mask:&#117;rl(//${away}/mask#m)" clip-path="image-set('//${away}/set' 1x)"/>
    <path class="b" d="M0 0H9V9Z" fill="url(//${away}/fill)" marker-end="url(http://${away}/marker#m)"/>`, `viewBox="0 0 800 300" onload="window.ran = 'svg'" style="background:url(//${away}/root)"`));
  assert.deepEqual(asked, []);
  assert.equal(found.ran, null);
  assert.equal(found.shown, "block");
  assert.equal(found.left, 0, "the drawing is taken out of the page again");
  assert.deepEqual([found.cool, found.hot], [1, 1]);
  for (const name of ["foreignObject", "iframe", "image", "script", "feImage", "animate", "a", "onload", "onclick"]) assert.ok(!found.names.includes(name), `${name} reached the page`);
});

test("a shape counts only where it is at least half opaque, through its opacity, clip and mask", async () => {
  const plain = await trace(svg(`<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>`));
  const shaded = await trace(svg(`<defs><radialGradient id="glow"><stop stop-color="#fff" stop-opacity=".48"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
    <circle cx="400" cy="150" r="400" fill="url(#glow)"/><rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>
    <g opacity=".6"><circle cx="300" cy="150" r="60" fill="#fff" opacity=".7"/></g><rect x="450" y="80" width="90" height="90" opacity=".4"/>`));
  sameLines(shaded, plain, "faint shading drew a line or punched a hole");
  const cut = await trace(svg(`<defs><clipPath id="c"><rect x="100" y="50" width="680" height="200"/></clipPath><mask id="m"><rect width="800" height="800" y="-200" fill="#fff"/><rect x="700" y="-200" width="200" height="800" fill="#000"/></mask></defs>
    <g mask="url(#m)"><rect x="100" y="-100" width="690" height="500" fill="${BLUE}" clip-path="url(#c)"/></g>`));
  sameLines(cut, plain, "a clip or a mask was ignored");
});

test("near-black paint is a hole, and only a hole with room for the halo holds one", async () => {
  const drawing = await trace(svg(`<rect y="0" width="800" height="300" x="0" fill="#000"/><rect x="50" y="20" width="700" height="260" fill="${BLUE}"/>
    <rect x="100" y="130" width="260" height="40" fill="#0a0a0c"/><circle cx="580" cy="150" r="95"/>`));
  const [left, top, right] = box(outlines(drawing)), scale = (right - left) / 700, at = (x, y) => [left + (x - 50) * scale, top + (y - 20) * scale];
  const within = (lines, x0, y0, x1, y1) => { const [a, b] = at(x0, y0), [c, d] = at(x1, y1); return points(lines).filter(([x, y]) => x > a && x < c && y > b && y < d).length; };
  assert.equal(within(drawing.lines, 105, 135, 355, 165), 0, "the narrow hole reads as empty");
  assert.equal(within(drawing.lines.filter(l => l.face >= 0), 520, 90, 640, 210), 0);
  assert.ok(within(halo(drawing), 485, 55, 675, 245) > 0, "the wide hole keeps its halo");
});

test("a background that covers the sheet is ground, whatever its colour", async () => {
  const body = hole => `<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/><circle cx="250" cy="150" r="60" fill="${hole}"/><circle cx="560" cy="150" r="60" fill="${RED}"/>`;
  const dark = await trace(svg(body("#000")));
  assert.equal(dark.faces.length, 2);
  for (const ground of ["#f4f1ea", "#7a1fd0"]) {
    sameLines(await trace(svg(`<rect width="100%" height="100%" fill="${ground}"/>${body(ground)}`)), dark, ground);
  }
});

test("cool paint that reads as one surface is one hill, and a real fold stays two", async () => {
  const faces = async body => (await trace(svg(body))).faces.length;
  const pair = (a, b, rest = "") => `<path d="M50 40H400V260H50Z" fill="${a}"/><path d="M400 40H750V260H400Z" fill="${b}"/>${rest}`;
  assert.equal(await faces(pair("#2f8cff", "#2468d8")), 1, "a soft step in colour");
  assert.equal(await faces(pair("#c8f4ff", "#2a1f9c")), 2, "a fold");
  assert.equal(await faces('<path d="M50 160H400V260H50Z" fill="#2f8cff"/><path d="M400 40H750V260H400Z" fill="#2468d8"/>'), 2, "a soft step where the outline turns a corner");
  const strip = await trace(svg(pair("#c8f4ff", "#2a1f9c", '<path d="M50 230H430V260H50Z" fill="#6a2fd0"/>')));
  assert.equal(strip.faces.length, 2, "a narrow strip is not a hill of its own");
  const [pale, deep] = [...strip.faces].sort((a, b) => b.light - a.light);
  assert.ok(pale.size > deep.size, "it joins the neighbour it shares the longest edge with");
});

test("the approved Hypher and Git lines stay where they were", async () => {
  for (const name of ["hypher", "git"]) {
    const drawing = await trace(poster(name));
    const off = approved[name].map(([hot, x, y]) => gap([x, y], drawing.lines.filter(l => l.face >= 0 && l.hot === hot))).sort((a, b) => a - b);
    assert.ok(off[off.length >> 1] < 0.1, `${name} typically moved ${off[off.length >> 1]}`);
    assert.ok(off[Math.floor(off.length * 0.95)] < 1 && off.at(-1) < 2, `${name} moved ${off.slice(-5)}`);
  }
  assert.deepEqual((await trace(poster("hypher"))).faces.map(f => f.hot), [false, false, false, true], "Hypher keeps its three wings and one crease");
});

test("a drawing is traced in seconds and leaves a dark moat round the red", async () => {
  const drawing = await trace(poster("git")), cool = outlines(drawing, 0);
  assert.ok(Math.min(...points(outlines(drawing, 1)).map(p => gap(p, cool))) > 5);
  // It takes about 3 seconds alone and took 20 before; the rest is room for a busy machine.
  for (const name of ["hypher", "git"]) assert.ok(await seconds(poster(name)) < 12, `${name} took ${await seconds(poster(name))} seconds`);
});

test("the drawing is plain JSON, the same every time, with honest shares", async () => {
  const text = svg(`<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/><rect x="100" y="50" width="150" height="200" fill="${RED}"/>`);
  const drawing = await trace(text), again = await trace(text, true);
  assert.ok(JSON.stringify(again) === JSON.stringify(drawing), "a second run gave other lines");
  assert.deepEqual(Object.keys(drawing), ["lines", "ends", "litShare", "accentShare", "faces"]);
  const [left, top, right, bottom] = box(outlines(drawing));
  assert.ok(Math.abs(drawing.litShare - (right - left + 3) * (bottom - top + 3) / (840 * 1190)) < 0.002, `lit ${drawing.litShare}`);
  assert.ok(Math.abs(drawing.accentShare - 0.25) < 0.01, `red ${drawing.accentShare}`);
});

test("memory follows the size of the sheet, not the number of shapes, and pixels are given back at once", async () => {
  const pile = n => svg(Array.from({ length: n }, (_, i) => `<rect x="20" y="20" width="760" height="140" fill="hsl(${200 + i} 80% 60%)"/>`).join(""));
  const used = text => page.evaluate(async s => {
    const kinds = ["Float32Array", "Float64Array", "Int32Array", "Int16Array", "Uint8Array"], real = kinds.map(k => window[k]), pens = OffscreenCanvasRenderingContext2D.prototype, read = pens.getImageData, pixels = [];
    let made = 0;
    kinds.forEach((k, i) => { window[k] = new Proxy(real[i], { construct: (Type, args) => { const a = new Type(...args); made += a.byteLength; return a; } }); });
    pens.getImageData = function (...at) { const d = read.apply(this, at); pixels.push(d.data.buffer); return d; };
    try { await window.__vyoContour.lines(s); } finally { kinds.forEach((k, i) => { window[k] = real[i]; }); pens.getImageData = read; }
    return { made, kept: pixels.filter(b => b.byteLength > 1e5).length, reads: pixels.length };
  }, text);
  const few = await used(pile(5)), more = await used(pile(25));
  assert.ok(more.made < 1.1 * few.made, `5 shapes made ${few.made} bytes, 25 made ${more.made}`);
  assert.ok(more.reads > 25 && more.kept === 0, `${more.kept} of ${more.reads} reads still hold their pixels`);
});

test("large thin rings, too many to hold open at once, still get their own lines each", async () => {
  const radii = [380, 340, 300, 260];
  const drawing = await trace(svg(radii.map(r => `<circle cx="400" cy="400" r="${r}" fill="none" stroke="${BLUE}" stroke-width="20"/>`).join(""), 'viewBox="0 0 800 800"'));
  const [left, top, right, bottom] = box(outlines(drawing)), scale = (right - left) / 780, at = points(drawing.lines.filter(l => l.face >= 0)).map(([x, y]) => Math.hypot(x - (left + right) / 2, y - (top + bottom) / 2) / scale);
  assert.equal(drawing.faces.length, radii.length);
  for (const r of radii) assert.ok(at.filter(d => Math.abs(d - r) < 11).length > 100, `ring ${r}`);
  assert.ok(at.every(d => radii.some(r => Math.abs(d - r) < 11)), "a line runs between the rings");
});

test("150 shapes stay under 300 KB and above the words", async () => {
  const drawing = await trace(svg(Array.from({ length: 150 }, (_, i) => `<rect x="${60 + i % 15 * 48}" y="${80 + Math.floor(i / 15) * 95}" width="40" height="80" rx="6" fill="hsl(${200 + i % 40} 80% 60%)"/>`).join(""), 'viewBox="0 0 840 1190"'));
  assert.equal(drawing.faces.length, 150);
  assert.ok(JSON.stringify(drawing).length < 300000, `${JSON.stringify(drawing).length} characters`);
  const [left, top, right, bottom] = box(drawing.lines);
  assert.ok(left > 0 && top > 0 && right < 840 && bottom < 900, `${[left, top, right, bottom]}`);
});

test("a drawing may use <use>, nested groups, strokes, any size and any place", async () => {
  const flat = await trace(svg(`<rect x="100" y="50" width="250" height="200" fill="${BLUE}"/><rect x="450" y="50" width="250" height="200" fill="${RED}"/>`));
  assert.deepEqual(flat.faces.map(f => f.hot), [false, true]);
  const same = {
    use: svg(`<defs><rect id="r" width="250" height="200"/><symbol id="s" viewBox="0 0 5 4" preserveAspectRatio="none"><rect width="5" height="4"/></symbol></defs><use href="#r" x="100" y="50" fill="${BLUE}"/><use xlink:href="#s" x="450" y="50" width="250" height="200" fill="${RED}"/>`),
    groups: svg(`<style>.cool{fill:${BLUE}}</style><g transform="translate(100 50) scale(2)" opacity=".9"><g transform="translate(-10 0)"><rect class="cool" x="10" width="125" height="100"/></g><g fill="${RED}"><rect x="175" width="125" height="100"/></g></g>`),
    strokes: svg(`<g fill="none" stroke-width="200"><path d="M100 150H350" stroke="${BLUE}"/><path d="M450 150H700" stroke="${RED}"/></g>`),
    outside: svg(`<g transform="translate(3000 -2000)"><rect x="100" y="50" width="250" height="200" fill="${BLUE}"/><rect x="450" y="50" width="250" height="200" fill="${RED}"/></g>`),
  };
  for (const [name, text] of Object.entries(same)) sameLines(await trace(text), flat, name);
  const tiny = await trace(svg(`<rect x="100" y="50" width="5" height="4" fill="${BLUE}"/><rect x="107" y="50" width="5" height="4" fill="${RED}"/>`));
  close(box(outlines(tiny)), [102, 332, 738, 548], 12, "a tiny drawing fills the stage");
  const alone = await trace(svg(`<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>`));
  assert.deepEqual([alone.faces.length, alone.accentShare, Object.keys(alone.ends).length], [1, 0, 0], "no red at all");
});

test("a thin red bar is opened to hold its lines without turning", async () => {
  const drawing = await trace(svg(`<rect x="100" y="50" width="600" height="60" fill="${BLUE}"/><path d="M150 180H650" stroke="${RED}" stroke-width="8"/>`));
  const [left, top, right, bottom] = box(outlines(drawing, 1)), scale = 640 / 600;
  assert.ok(Math.abs(right - left + 3 - 500 * scale) < 4 && bottom - top > 30, `${[left, top, right, bottom]}`);
  assert.ok(drawing.faces.find(f => f.hot).levels >= 3);
  assert.ok(points(outlines(drawing, 1)).filter(([, y]) => y < top + 1).some(([x]) => x < left + 30), "its long edge stays level");
});

test("a drawing that cannot work says in one sentence what to change", async () => {
  const visible = /^Contour needs a visible subject\. Draw a light object on black\.$/, broad = /^Contour needs broader shapes\. Enlarge the subject and draw solid faces\.$/;
  const crowded = /^Contour cannot hold this much detail\. Draw one object with fewer, simpler shapes\.$/;
  const cases = {
    empty: [svg(""), visible], black: [svg('<rect x="100" y="50" width="600" height="200" fill="#0a0a0c"/>'), visible],
    faint: [svg('<rect x="100" y="50" width="600" height="200" fill="#fff" opacity=".3"/>'), visible], ground: [svg(`<rect width="800" height="300" fill="${BLUE}"/>`), visible],
    hairline: [svg(`<path d="M60 200Q400 -100 740 200" fill="none" stroke="${BLUE}" stroke-width="1.5"/>`), broad],
    torn: [svg(`<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/><path d="M0 0`).slice(0, -8), /^Contour cannot read the drawing\. Write it as one complete, well-formed <svg>\.$/],
    crowded: [svg("<g/>".repeat(6001) + `<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>`), crowded],
    dense: [svg(`<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>`.repeat(400)), crowded],
    padded: [svg("<g/>".repeat(5000) + `<rect x="100" y="50" width="600" height="200" fill="${BLUE}"/>`.repeat(40)), crowded],
    crumbled: [svg(`<path fill="${BLUE}" d="${Array.from({ length: 600 }, (_, i) => `M${20 + i % 40 * 20} ${20 + Math.floor(i / 40) * 20}h17v17h-17z`).join("")}"/>`, 'viewBox="0 0 840 1190"'), crowded],
    speck: [svg(`<circle cx="400" cy="150" r="1e-9" fill="${BLUE}"/>`), visible],
  };
  for (const [name, [text, message]] of Object.entries(cases)) {
    const said = await page.evaluate(s => window.__vyoContour.lines(s).then(() => "it was drawn", e => e.message), text);
    assert.match(said, message, name);
  }
  // The clock jumps a minute once so many shapes have been pictured.
  const slow = jump => page.evaluate(async ([s, jump]) => {
    const { decode } = HTMLImageElement.prototype, { now } = Performance.prototype;
    let pictures = 0;
    HTMLImageElement.prototype.decode = function () { return decode.call(this).then(() => { pictures++; }); };
    performance.now = () => now.call(performance) + (pictures >= jump ? 60000 : 0);
    try { return { said: await window.__vyoContour.lines(s).then(() => "it was drawn", e => e.message), pictures }; } finally { delete performance.now; HTMLImageElement.prototype.decode = decode; }
  }, [svg(`<rect x="100" y="50" width="600" height="60" fill="${BLUE}"/>`), jump]);
  const { said, pictures } = await slow(Infinity);
  assert.ok(said === "it was drawn" && pictures > 1);
  const early = await slow(1), late = await slow(pictures);
  assert.match(early.said, crowded, "slow while the shapes are pictured");
  assert.equal(early.pictures, 1);
  assert.match(late.said, crowded, "slow while the lines are drawn");
  assert.equal(await page.evaluate(() => document.body.childNodes.length), 0, "a failed drawing is taken out of the page too");
});

// ---------------------------------------------------------------- the painter
const square = (x, size) => [[x, 100], [x + size, 100], [x + size, 100 + size], [x, 100 + size], [x, 100]];
const hand = {
  lines: [
    ...[0, 1].map(i => ({ face: -1, hot: 0, i, n: 2, len: 400, pts: square(90 - i * 5, 100), tone: 1 })),
    ...[0, 1, 2].flatMap(face => [0, 1, 2].map(i => ({ face, hot: face === 2 ? 1 : 0, i, n: 3, len: 4 * (90 - 20 * i), pts: square(100 + face * 150 + i * 10, 90 - 20 * i), tone: 1 }))),
  ],
  ends: { 2: [[400, 100], [490, 190]] },
};
// What a painter puts on the canvas at each phase: for every line the share of it that shows, times its alpha.
const record = phases => page.evaluate(([drawing, phases]) => {
  const calls = new Set(), paths = [];
  const Real = window.Path2D;
  window.Path2D = class { constructor() { paths.push(this); } moveTo() {} lineTo() {} };
  let dash = [], shown;
  const ctx = new Proxy({
    setLineDash: d => { dash = d; },
    stroke(path) {
      const i = paths.indexOf(path), L = drawing.lines[i].len, on = !dash.length ? 1 : dash.length === 2 ? dash[0] / L : (dash[0] + dash[2]) / L;
      shown[i] = Math.max(shown[i], this.globalAlpha * on);
    },
  }, { get: (o, k) => { if (!(k in o)) o[k] = () => {}; if (typeof o[k] === "function") calls.add(k); return typeof o[k] === "function" ? o[k].bind(o) : o[k]; } });
  const paint = window.__vyoContour.painter(ctx, drawing, 8);
  window.Path2D = Real;
  return { frames: phases.map(phase => { shown = drawing.lines.map(() => 0); paint(phase); return shown.map(v => +v.toFixed(3)); }), calls: [...calls].sort() };
}, [hand, phases]);

test("phase 0 is the whole still, the loop ends on it, and the painter only draws lines", async () => {
  const { frames, calls } = await record([0, 0.1, 0.4, 0.79, 0.999, 1, 0]);
  assert.deepEqual(frames[0].slice(2), Array(9).fill(1));
  assert.ok(frames[0][0] > frames[0][1] && frames[0][1] > 0, "the halo fades outward");
  for (const i of [1, 3, 4, 5, 6]) assert.deepEqual(frames[i], frames[0]);
  assert.notDeepEqual(frames[2], frames[0]);
  assert.deepEqual(calls, ["restore", "save", "setLineDash", "stroke"]);
});

// Recorded from the approved mockup's own painter: two halo lines, then two cool faces and the red one, edge to crest.
const BEATS = [
  [0.794, 0.288, 0.794, 1, 1, 0.794, 1, 1, 0.973, 1, 1],
  [0, 0, 0, 0.018, 0.324, 0, 0.018, 0.324, 0.137, 0.039, 0],
  [0, 0, 0, 0.655, 1, 0, 0.112, 0.908, 0, 0, 0],
  [0, 0, 0.847, 1, 1, 0.288, 0.993, 1, 0, 0, 0],
  [0.8, 0.249, 1, 1, 1, 1, 1, 1, 0.262, 0.188, 0.056],
  [0.8, 0.325, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];
test("the approved beats do not move: sink, draw crest first, red last", async () => {
  const { frames } = await record([0.22, 0.3, 0.45, 0.55, 0.65, 0.74]);
  assert.deepEqual(frames, BEATS);
});

test("shrunk to 280 pixels the lines stay bright, and at full size the gaps between them stay open", async () => {
  const drawing = await trace(poster("hypher"));
  const { small, open, red, blue } = await page.evaluate(drawing => {
    const sheet = (w, h) => new OffscreenCanvas(w, h).getContext("2d", { willReadFrequently: true });
    const full = sheet(1680, 2380), lit = sheet(1680, 2380);
    full.fillStyle = "#050507";
    full.fillRect(0, 0, 1680, 2380);
    full.setTransform(2, 0, 0, 2, 0, 0);
    window.__vyoContour.painter(full, drawing, 8)(0);
    lit.setTransform(2, 0, 0, 2, 0, 0);
    for (const l of drawing.lines) if (l.face >= 0 && l.i === 0) {
      const path = new Path2D();
      l.pts.forEach(([x, y]) => path.lineTo(x, y));
      lit.fillStyle = l.hot ? "#f00" : "#00f";
      lit.fill(path);
    }
    const shrink = from => { const to = sheet(280, 397); to.imageSmoothingQuality = "high"; to.drawImage(from.canvas, 0, 0, 280, 397); return to.getImageData(0, 0, 280, 397).data; };
    const luma = (d, i) => 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2], a = shrink(full), m = shrink(lit);
    let sum = 0, area = 0;
    for (let i = 0; i < a.length; i += 4) { sum += luma(a, i) * m[i + 3]; area += m[i + 3]; }
    const A = full.getImageData(0, 0, 1680, 2380).data, M = lit.getImageData(0, 0, 1680, 2380).data;
    let dark = 0, all = 0;
    const chroma = { red: [0, 0], blue: [0, 0] };
    for (let i = 0; i < A.length; i += 4) if (M[i + 3] === 255) {
      all++;
      if (luma(A, i) < 30) dark++;
      else { const c = chroma[M[i] ? "red" : "blue"]; c[0] += Math.max(A[i], A[i + 1], A[i + 2]) - Math.min(A[i], A[i + 1], A[i + 2]); c[1]++; }
    }
    return { small: sum / area, open: dark / all, red: chroma.red[0] / chroma.red[1], blue: chroma.blue[0] / chroma.blue[1] };
  }, drawing);
  assert.ok(small > 50, `mean brightness ${small}`);
  assert.ok(open > 0.5, `only ${open} of the lit area is dark`);
  assert.ok(red > 1.2 * blue, `red ${red} against blue ${blue}`);
});
