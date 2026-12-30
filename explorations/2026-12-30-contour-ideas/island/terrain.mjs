import path from "node:path";

// The land: a mouse pointer seen from above, one hill per source file.
// Units are the cursor's own: tip at 0,0, about 900 long.
const POINTER = [[0, 0], [0, 775], [172, 612], [292, 900], [432, 842], [312, 556], [556, 556]];

export const INTERVAL = 1.2;                      // height between two contours
export const BANDS = [3, 6, 9, 13, 17].map((n) => n * INTERVAL); // the contours where the colour steps up
const GRAIN = { angle: 1.15, stretch: 1.5 }; // ridges run one way, along the pointer
const SLOPE = 0.23, DIP = INTERVAL * 1.4, REACH = 110, CARVE = 0.5;  // how steep; how far a pass lies below its lower summit

export function random(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32; };
}
export function noise(seed, size) {
  const r = random(seed), n = 256, g = Array.from({ length: n * n }, () => r() * 2 - 1);
  const f = (t) => t * t * (3 - 2 * t);
  return (x, y) => { x = x / size + 60; y = y / size + 60; const i = Math.floor(x), j = Math.floor(y), u = f(x - i), v = f(y - j), at = (a, b) => g[(b & 255) * n + (a & 255)];
    return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v; };
}
// Corners stay exact; the edges between them are cut by hand, in short straight strokes.
export const CURSOR = (() => {
  const r = random(21), out = [];
  POINTER.forEach(([ax, ay], i) => {
    const [bx, by] = POINTER[(i + 1) % POINTER.length], l = Math.hypot(bx - ax, by - ay), n = Math.max(2, Math.round(l / 88));
    out.push([ax, ay]);
    for (let k = 1; k < n; k++) { const t = (k + (r() - 0.5) * 0.5) / n, off = (r() - 0.5) * 9; out.push([ax + (bx - ax) * t - (by - ay) / l * off, ay + (by - ay) * t + (bx - ax) / l * off]); }
  });
  return out;
})();
export const inset = (poly, w) => poly.map((p, i) => { // the same cut, w further inland, corners still sharp
  const a = poly.at(i - 1), b = poly[(i + 1) % poly.length], unit = (q, s) => { const l = Math.hypot(s[0] - q[0], s[1] - q[1]); return [(s[1] - q[1]) / l, -(s[0] - q[0]) / l]; };
  const m = unit(a, p), n = unit(p, b), k = w / (1 + m[0] * n[0] + m[1] * n[1]);
  return [p[0] + (m[0] + n[0]) * k, p[1] + (m[1] + n[1]) * k];
});
export function edgeDistance(poly, x, y) { // positive inside
  let best = Infinity, inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j], [bx, by] = poly[i], dx = bx - ax, dy = by - ay;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)));
    best = Math.min(best, Math.hypot(x - ax - t * dx, y - ay - t * dy));
    if (ay > y !== by > y && x < ax + ((y - ay) / dy) * dx) inside = !inside;
  }
  return inside ? best : -best;
}
const ca = Math.cos(GRAIN.angle), sa = Math.sin(GRAIN.angle);
const flat = (x, y) => [(x * ca + y * sa) / GRAIN.stretch, -x * sa + y * ca]; // squeeze the grain out
const back = (u, v) => [u * GRAIN.stretch * ca - v * sa, u * GRAIN.stretch * sa + v * ca];

export const heightOf = (lines) => 3 + lines ** 0.42; // longer file, taller hill
// A folder is one range: each hill joins the nearest taller hill of its folder, or of the folder around it.
const kin = (p, q) => q.folder === p.folder || path.dirname(p.folder) === q.folder;
const join = (hills) => hills.map((p, i) => { let to = null, d = p.h < 8.8 ? 0 : REACH; for (let j = 0; j < i; j++) if (kin(p, hills[j])) { const e = Math.hypot(p.u - hills[j].u, p.v - hills[j].v); if (e < d) { d = e; to = hills[j]; } } return to; });
function onPass(p, q, u, v) { // height of the ridge from p up to q, seen from u,v
  const du = q.u - p.u, dv = q.v - p.v, t = Math.max(0, Math.min(1, ((u - p.u) * du + (v - p.v) * dv) / (du * du + dv * dv || 1)));
  const crest = Math.max(p.h - DIP * Math.min(1, t / 0.3), t > 0.3 ? p.h - DIP + (q.h - p.h + DIP) * (t - 0.3) / 0.7 : 0);
  return { h: crest - SLOPE * Math.hypot(u - p.u - t * du, v - p.v - t * dv), t, du, dv };
}
export function layOut(units, anchors, unbend, seed, rounds = 2500) {
  const r = random(seed);
  const hills = units.map((f) => { const a = flat(...anchors[f.folder]); return { ...f, h: heightOf(f.lines), a, u: a[0] + (r() - 0.5) * 50, v: a[1] + (r() - 0.5) * 70 }; }).sort((p, q) => q.h - p.h);
  let links;
  const inland = (u, v) => edgeDistance(CURSOR, ...unbend(...back(u, v)));
  const crowded = (p, u, v) => inland(u, v) < 26 || hills.some((q, i) => q !== p && (Math.hypot(q.u - u, q.v - v) < (Math.abs(q.h - p.h) + 1.85 * DIP) / SLOPE || (links[i] && links[i] !== p && onPass(q, links[i], u, v).h > p.h - 1.8 * DIP)));
  for (let n = 0; n < rounds; n++) {
    const pull = 0.02 * Math.max(0, 1 - n / (rounds * 0.6));
    for (const p of hills) { const k = p.h > 17.2 ? 0.5 : pull; p.u += (p.a[0] - p.u) * k; p.v += (p.a[1] - p.v) * k; }
    for (let i = 0; i < hills.length; i++) for (let j = 0; j < i; j++) {
      const lo = hills[i], hi = hills[j], du = lo.u - hi.u || 0.01, dv = lo.v - hi.v || 0.01, d = Math.hypot(du, dv), need = (hi.h - lo.h + 2 * DIP) / SLOPE + 1;
      if (d < need) { const m = (need - d) / d * 0.5, w = hi.h / (hi.h + lo.h); lo.u += du * m * w; lo.v += dv * m * w; hi.u -= du * m * (1 - w); hi.v -= dv * m * (1 - w); }
    }
    links = join(hills);
    for (const s of hills) hills.forEach((p, i) => { const q = links[i]; if (!q || s === p || s === q) return; const at = onPass(p, q, s.u, s.v), over = at.h - (s.h - 2 * DIP); if (over > 0) { const l = Math.hypot(at.du, at.dv) || 1, side = Math.sign((s.u - p.u) * -at.dv + (s.v - p.v) * at.du) || 1; s.u -= at.dv / l * side * over / SLOPE * 0.5; s.v += at.du / l * side * over / SLOPE * 0.5; } });
    if (n > rounds * 0.4 && n < rounds * 0.9 && n % 150 === 0) for (const p of hills) if (p.h < 13 && crowded(p, p.u, p.v)) { // no room here: try the nearest open ground
      let best = 150;
      for (let k = 0; k < 400; k++) { const [u, v] = flat(r() * 556, r() * 890), d = Math.hypot(u - p.a[0], v - p.a[1]); if (d < best && !crowded(p, u, v)) { best = d; p.u = u; p.v = v; } }
    }
    for (const p of hills) {
      const [X, Y] = back(p.u, p.v), [x, y] = unbend(X, Y), want = 27 + Math.max(0, p.h - 8), d = edgeDistance(CURSOR, x, y);
      if (d < want) { const gx = edgeDistance(CURSOR, x + 1, y) - edgeDistance(CURSOR, x - 1, y), gy = edgeDistance(CURSOR, x, y + 1) - edgeDistance(CURSOR, x, y - 1), l = Math.hypot(gx, gy) || 1; [p.u, p.v] = flat(X + gx / l * (want - d) * 0.7, Y + gy / l * (want - d) * 0.7); }
    }
  }
  // A pass that would swallow another hill is left out.
  hills.forEach((p, i) => { p.to = links[i] && hills.every((s) => s === p || s === links[i] || onPass(p, links[i], s.u, s.v).h < s.h - 1.8 * DIP) ? links[i] : null; [p.x, p.y] = unbend(...back(p.u, p.v)); });
  return hills; // x, y is where the summit lands on the page's island
}
// Big hills are carved: gullies fall away faster, ridges keep the plain slope. Every way down is still down.
function hillAt(p, u, v) {
  const du = u - p.u, dv = v - p.v, d = Math.hypot(du, dv);
  if (p.h < 9.5 || d < 1 || d * SLOPE > p.h) return p.h - SLOPE * d;
  const a = Math.atan2(dv, du) + d * 0.004, phase = p.lines * 1.7;
  return p.h - SLOPE * d * (1 + CARVE * (0.45 * Math.abs(Math.sin(a * 1.5 + phase)) + 0.55 * Math.abs(Math.sin(a * 2.5 + 2 * phase))));
}
export function heightAt(hills, x, y) {
  const [u, v] = flat(x, y); let best = 0;
  for (const p of hills) { best = Math.max(best, hillAt(p, u, v)); if (p.to) best = Math.max(best, onPass(p, p.to, u, v).h); }
  return best;
}
// Flood the finished ground from the top down and list every summit that stands at least `drop` clear of its pass.
export function summits({ v, nx, ny, step, x0, y0 }, drop) {
  const order = [...v.keys()].filter((k) => v[k] > 0.5).sort((a, b) => v[b] - v[a]), up = new Int32Array(v.length).fill(-1), found = [];
  const root = (k) => { while (up[k] !== k) k = up[k] = up[up[k]]; return k; };
  for (const k of order) {
    up[k] = k; const i = k % nx, j = (k - i) / nx;
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]) {
      const n = k + di + dj * nx; if (i + di < 0 || i + di >= nx || j + dj < 0 || j + dj >= ny || up[n] < 0) continue;
      let a = root(k), b = root(n); if (a === b) continue; if (v[a] < v[b]) [a, b] = [b, a];
      if (v[b] - v[k] >= drop) found.push(b); up[b] = a;
    }
  }
  for (const k of order) if (up[k] === k) found.push(k);
  return found.map((k) => ({ x: x0 + (k % nx) * step, y: y0 + Math.floor(k / nx) * step, h: v[k] }));
}
// Outlines of {field >= level} on a grid, as closed rings.
export function rings(grid, level) {
  const { nx, ny, step, x0, y0, v } = grid, next = new Map(), at = (i, j) => (i < 0 || j < 0 || i >= nx || j >= ny ? -1e6 : v[j * nx + i]);
  const pt = {}, key = (i, j, h) => `${i},${j},${h}`;
  const cross = (i, j, h) => { const k = key(i, j, h); if (!pt[k]) { const a = at(i, j), b = h ? at(i + 1, j) : at(i, j + 1), t = Math.max(0.02, Math.min(0.98, (level - a) / (b - a))); pt[k] = [x0 + (i + (h ? t : 0)) * step, y0 + (j + (h ? 0 : t)) * step]; } return k; };
  for (let j = -1; j < ny; j++) for (let i = -1; i < nx; i++) {
    const c = (at(i, j) >= level) | (at(i + 1, j) >= level) << 1 | (at(i + 1, j + 1) >= level) << 2 | (at(i, j + 1) >= level) << 3;
    if (!c || c === 15) continue;
    const T = () => cross(i, j, 1), B = () => cross(i, j + 1, 1), L = () => cross(i, j, 0), R = () => cross(i + 1, j, 0);
    const s = { 1: [L, T], 2: [T, R], 3: [L, R], 4: [R, B], 5: [L, T, R, B], 6: [T, B], 7: [L, B], 8: [B, L], 9: [B, T], 10: [T, R, B, L], 11: [B, R], 12: [R, L], 13: [R, T], 14: [T, L] }[c];
    for (let n = 0; n < s.length; n += 2) next.set(s[n](), s[n + 1]());
  }
  const out = [];
  while (next.size) { let [k] = next.keys(); const ring = []; while (next.has(k)) { ring.push(pt[k]); const n = next.get(k); next.delete(k); k = n; } if (ring.length > 3) out.push(ring); }
  return out;
}
export const area = (r) => r.reduce((s, [x, y], i) => { const [a, b] = r[(i + 1) % r.length]; return s + x * b - a * y; }, 0) / 2;
export function cut(ring, tol) { // knife facets
  const dp = (p) => { const [a, b] = [p[0], p[p.length - 1]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; let m = 0, k = 0; for (let i = 1; i < p.length - 1; i++) { const d = Math.abs((b[0] - a[0]) * (p[i][1] - a[1]) - (b[1] - a[1]) * (p[i][0] - a[0])) / l; if (d > m) { m = d; k = i; } } return m > tol ? [...dp(p.slice(0, k + 1)).slice(0, -1), ...dp(p.slice(k))] : [a, b]; };
  let far = 0, m = 0; ring.forEach((p, i) => { const d = Math.hypot(p[0] - ring[0][0], p[1] - ring[0][1]); if (d > m) { m = d; far = i; } });
  return [...dp(ring.slice(0, far + 1)).slice(0, -1), ...dp([...ring.slice(far), ring[0]]).slice(0, -1)];
}
