// A smooth two-summit landscape and exact level lines on it.
const unit = ([x, y]) => { const l = Math.hypot(x, y); return [x / l, y / l]; };

// rise = lines each summit stands above the pass. The slope is solved so the pass lands on exactly 0.
export function landscape({ a, b, rise, soft = 1.6, warp = [], round = 0.8 }) {
  const bend = (x, y) => warp.reduce(([u, v], [amp, wave, dir, phase]) => {
    const t = ((x * Math.cos(dir) + y * Math.sin(dir)) / wave) * 2 * Math.PI + phase;
    return [u - Math.sin(dir) * amp * Math.sin(t), v + Math.cos(dir) * amp * Math.sin(t)];
  }, [x, y]);
  const [A, B] = [a, b].map((p) => ({ ...p, c: bend(p.x, p.y) }));
  const cone = (P, u, v, step) => {
    const [dx, dy] = [u - P.c[0], v - P.c[1]], [c, s] = [Math.cos(P.turn ?? 0), Math.sin(P.turn ?? 0)];
    const q = Math.hypot((dx * c + dy * s) / (P.long ?? 1), (dy * c - dx * s) * (P.long ?? 1)) / step;
    return Math.hypot(q, round) - round;
  };
  const build = (step) => {
    const raw = (x, y) => {
      const [u, v] = bend(x, y), p = rise[0] - cone(A, u, v, step), q = rise[1] - cone(B, u, v, step), m = Math.max(p, q);
      return m + soft * Math.log(Math.exp((p - m) / soft) + Math.exp((q - m) / soft));
    };
    const e = 0.05;
    const grad = (x, y) => [(raw(x + e, y) - raw(x - e, y)) / (2 * e), (raw(x, y + e) - raw(x, y - e)) / (2 * e)];
    const hess = (x, y) => { const d = 0.5, r = grad(x + d, y), l = grad(x - d, y), t = grad(x, y + d), o = grad(x, y - d); return [(r[0] - l[0]) / (2 * d), (r[1] - l[1] + t[0] - o[0]) / (4 * d), (t[1] - o[1]) / (2 * d)]; };
    const settle = (x, y) => { for (let i = 0; i < 60; i++) { const [g, k] = grad(x, y), [p, q, r] = hess(x, y), det = p * r - q * q; let dx = (r * g - q * k) / det, dy = (p * k - q * g) / det; const l = Math.hypot(dx, dy), m = l > 20 ? 20 / l : 1; x -= dx * m; y -= dy * m; if (l < 1e-7) break; } return [x, y]; };
    // the pass is the lowest point on the walk between the summits, then Newton's method
    let low = [0, 0, Infinity];
    for (let t = 0.02; t < 1; t += 0.02) { const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = raw(x, y); if (z < low[2]) low = [x, y, z]; }
    const pass = settle(low[0], low[1]);
    return { raw, grad, hess, pass, tops: [settle(a.x, a.y), settle(b.x, b.y)] };
  };
  let [lo, hi] = [5, 200], L;
  for (let i = 0; i < 50; i++) { const step = (lo + hi) / 2; L = build(step); L.step = step; (L.raw(...L.tops[0]) - L.raw(...L.pass) < rise[0]) ? (hi = step) : (lo = step); }
  const zero = L.raw(...L.pass);
  return { ...L, height: (x, y) => L.raw(x, y) - zero };
}

// Follow one level from a start point until it closes.
function follow(L, level, start, dir, end = start, ds = 1.5) {
  const out = [start]; let [x, y] = start, t = dir;
  for (let i = 0; i < 20000; i++) {
    const slope = (px, py) => { const g = unit(L.grad(px, py)); const s = Math.sign(-g[1] * t[0] + g[0] * t[1]) || 1; return [-g[1] * s, g[0] * s]; };
    if (i) t = slope(x, y);
    const mid = i ? slope(x + t[0] * ds / 2, y + t[1] * ds / 2) : t;
    x += mid[0] * ds; y += mid[1] * ds; t = mid;
    for (let k = 0; k < 4; k++) { const g = L.grad(x, y), n = g[0] ** 2 + g[1] ** 2, e = L.height(x, y) - level; if (n < 1e-12) break; x -= g[0] * e / n; y -= g[1] * e / n; }
    if (i > 8 && Math.hypot(x - end[0], y - end[1]) < ds * 1.2) return out;
    out.push([x, y]);
  }
  throw new Error(`level ${level} never closed`);
}

export function ring(L, level, from, dir) {
  let r = 0; const at = (r) => [from[0] + dir[0] * r, from[1] + dir[1] * r];
  while (L.height(...at(r)) > level) r += 2;
  let [lo, hi] = [r - 2, r];
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; L.height(...at(m)) > level ? (lo = m) : (hi = m); }
  const p = at(lo), g = unit(L.grad(...p));
  return follow(L, level, p, [-g[1], g[0]]);
}

// The line at the pass: out along one asymptote, round summit A, straight through the pass, round summit B.
export function eight(L) {
  const [p, q, r] = L.hess(...L.pass), S = L.pass;
  const root = Math.sqrt(q * q - p * r), dirs = [unit([-q + root, p]), unit([-q - root, p])];
  const toA = [L.tops[0][0] - S[0], L.tops[0][1] - S[1]], dot = (u, v) => u[0] * v[0] + u[1] * v[1];
  const [u, v] = dirs.map((d) => (dot(d, toA) > 0 ? d : [-d[0], -d[1]]));
  const loopA = follow(L, 0, S, u), loopB = follow(L, 0, S, [-v[0], -v[1]]);
  return { loopA, loopB, angle: Math.acos(dot(u, v)) * 180 / Math.PI };
}

// Evenly spaced points along a traced line, first point kept; a closed line drops its repeat.
const even = (pts, gap = 24) => {
  const p = [...pts, pts[0]], at = [0];
  for (let i = 1; i < p.length; i++) at.push(at[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const n = Math.max(20, Math.round(at.at(-1) / gap)), out = [];
  for (let k = 0, i = 1; k < n; k++) { const s = (at.at(-1) * k) / n; while (at[i] < s) i++; const f = (s - at[i - 1]) / (at[i] - at[i - 1] || 1); out.push([p[i - 1][0] + (p[i][0] - p[i - 1][0]) * f, p[i - 1][1] + (p[i][1] - p[i - 1][1]) * f]); }
  return out;
};
const spline = (p, before, after) => {
  const q = [before, ...p, ...after], f = (v) => v.toFixed(2);
  let s = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 1; i < q.length - 2; i++) { const [a, b, c, e] = q.slice(i - 1, i + 3); s += `C${[b[0] + (c[0] - a[0]) / 6, b[1] + (c[1] - a[1]) / 6, c[0] - (e[0] - b[0]) / 6, c[1] - (e[1] - b[1]) / 6, c[0], c[1]].map(f).join(" ")}`; }
  return s + "Z";
};
export const closed = (pts) => { const p = even(pts); return spline(p, p.at(-1), [p[0], p[1]]); };
export const loop = (pts) => { const p = even(pts); return spline(p, p[0], [p[0], p[0]]); }; // keeps the corner at the pass
export const both = (a, b) => { const p = [...even(a), ...even(b)]; return spline(p, p.at(-1), [p[0], p[1]]); }; // one stroke, straight through the pass
// Shortest distance between two traced lines.
export const nearest = (p, q) => Math.min(...p.map((a) => Math.min(...q.map((b) => Math.hypot(a[0] - b[0], a[1] - b[1])))));
