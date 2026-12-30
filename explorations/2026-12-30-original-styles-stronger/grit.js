// The grit dial. grit 0 never reaches this file (styles.js prints the clean remaster, byte for byte).
// Above 0 the same faces are first exposed as light or ink, then dragged through a wake whose strata are real files,
// and only then screened, plotted or printed. The roughness is in the process, not laid over a finished picture.
(function () {
  "use strict";
  const { W, H, Z, W2, H2, clamp, lerp, smooth, hash, rgb, coverage, visible, bounds, night, day, NIGHT, words, field, flush } = window.LUM;
  const N = W2 * H2, lin = (v) => Math.pow(v / 255, 2.2), F = () => new Float32Array(N);

  // ---- the scan ----------------------------------------------------------------------------------------------
  /** Smooth noise whose lattice is the files themselves: each knot is how a file ranks by length among all files. */
  function scan(files) {
    const order = files.map((f, i) => [f[1], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), rank = new Float32Array(files.length);
    order.forEach(([, i], k) => (rank[i] = k / (files.length - 1)));
    const at = (i, j, s) => rank[(((i * 73 + j * 151 + s * 37 + ((i * j) % 97) * 11) % rank.length) + rank.length) % rank.length];
    const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), a = smooth(0, 1, x - i), b = smooth(0, 1, y - j); return lerp(lerp(at(i, j, s), at(i + 1, j, s), a), lerp(at(i, j + 1, s), at(i + 1, j + 1, s), a), b); };
    return { rank, noise, fbm: (x, y, s) => 0.6 * noise(x, y, s) + 0.28 * noise(x * 2.1, y * 2.1, s + 5) + 0.12 * noise(x * 4.3, y * 4.3, s + 9) };
  }
  const nameHash = (s, k) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h ^= h >>> 13; h = Math.imul(h, 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

  /** The wake: one stratum per file, in path order, as tall as the file is long. The dial only changes how far it moves. */
  function strata(cfg, S, snap) {
    const g = cfg.grit, w = cfg.wake, files = cfg.files, n = cfg.style === "contour" ? w.folds : w.count, out = [], from = w.from, start = lerp(w.mid, w.raw, smooth(0.3, 1, g));
    const pickd = Array.from({ length: n }, (_, i) => { const k = Math.floor(((i + 0.5) * files.length) / n); return [files[k][0], files[k][1], S.rank[k]]; });
    const hs = pickd.map((f) => 0.5 + Math.pow(f[1], 0.62)), tot = hs.reduce((a, b) => a + b, 0); let y = from;
    pickd.forEach(([name, loc, q], i) => {
      const y0 = y; y += (hs[i] * (H - from)) / tot; const u = [1, 2, 3, 4].map((k) => nameHash(name, k)), m = (y0 + y) / 2, a = smooth(start, start + w.ramp, m);
      out.push({ y0: snap ? Math.round(y0 / snap) * snap : y0, y1: snap ? Math.round(y / snap) * snap : y, q, u, a, loc, name,
        dx: (u[0] < 0.62 ? -1 : 1) * (0.1 + 0.9 * Math.pow(q, 1.6)) * 105 * g * a, len: (14 + 170 * u[1] * u[1]) * g * a * (0.5 + 0.8 * q), hold: u[2] < 0.42 ? 0.85 * a : 0,
        split: (3 + 13 * u[3]) * g * a, carry: a > 0.35 && u[1] > 0.36 ? a * smooth(0.25, 0.8, g) : 0 });
    });
    const rows = new Int16Array(H2).fill(-1);
    out.forEach((s, i) => { for (let y = Math.max(0, Math.round(s.y0 * Z)); y < Math.min(H2, Math.round(s.y1 * Z)); y++) rows[y] = i; });
    return { list: out, at: (Y) => out[rows[clamp(Y | 0, 0, H2 - 1)]] };
  }

  /** How far left a row may reach before it would touch the words. */
  function sanctuary(cfg) {
    const c = new OffscreenCanvas(W2, H2), g = c.getContext("2d"), right = words(g, cfg, "#000", "#000"), { size, base, lines, x } = cfg.type;
    const boxes = right.map((r, i) => { const b = base - 40 - (lines.length - 1 - i) * size; return [b - size * 0.8, b + size * 0.25, r]; }); boxes.push([base - 14, base + 8, x + 220]);
    const lim = new Float32Array(H2);
    for (let y = 0; y < H2; y++) for (const [a, b, r] of boxes) { const d = Math.max(0, a - y / Z, y / Z - b); if (d < 230) lim[y] = Math.max(lim[y], (r + 14) * smooth(230, 0, d)); }
    return (X, Y, soft = 46) => { const l = lim[clamp(Y | 0, 0, H2 - 1)]; return (l <= 0 ? 1 : smooth(l, l + soft, X / Z)) * (Y / Z > 520 ? lerp(1, smooth(60, 330, X / Z), smooth(520, 640, Y / Z)) : 1); };
  }

  // ---- plates ------------------------------------------------------------------------------------------------
  function box(a, w, h, r, floor = 0) {
    const t = new Float32Array(a.length), n = 2 * r + 1;
    for (let y = 0; y < h; y++) { let s = 0; const o = y * w; for (let x = -r; x < w; x++) { if (x + r < w) s += a[o + x + r]; if (x - r - 1 >= 0) s -= a[o + x - r - 1]; if (x >= 0) t[o + x] = s / n; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y < h; y++) { if (y + r < h) s += t[(y + r) * w + x]; if (y - r - 1 >= 0) s -= t[(y - r - 1) * w + x]; if (y >= 0) a[y * w + x] = Math.max(floor, s / n); } }
  }
  /** Gaussian-like blur, radius in sheet pixels. Wide ones work on a coarser grid. */
  function blur(src, sigma) {
    const q = sigma > 24 ? 8 : sigma > 6 ? 4 : 1, w = Math.ceil(W2 / q), h = Math.ceil(H2 / q), a = new Float32Array(w * h), c = new Float32Array(w * h);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const j = ((y / q) | 0) * w + ((x / q) | 0); a[j] += src[y * W2 + x]; c[j]++; }
    for (let i = 0; i < a.length; i++) a[i] /= c[i];
    const r = Math.max(1, Math.round((sigma * Z) / q)); for (let k = 0; k < 3; k++) box(a, w, h, r);
    if (q === 1) return a;
    const out = F();
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const gx = clamp((x + 0.5) / q - 0.5, 0, w - 1.001), gy = clamp((y + 0.5) / q - 0.5, 0, h - 1.001), i = gx | 0, j = gy | 0, u = gx - i, v = gy - j, o = j * w + i; out[y * W2 + x] = lerp(lerp(a[o], a[o + 1], u), lerp(a[o + w], a[o + w + 1], u), v); }
    return out;
  }
  /** Walk every visible pixel of every face once. */
  function each(D, fn, trap = 0) {
    for (const f of D.faces) { const cov = visible(f, D, f.ink === "red" ? 0 : trap), [x0, y0, x1, y1] = bounds(cov); for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * W2 + x; if (cov[i]) { const [t, r] = f.at((x + 0.5) / Z, (y + 0.5) / Z); fn(i, f, clamp(t, 0, 1), clamp(r, 0, 1), cov[i], x, y); } } }
  }
  /** The shape itself, and how far each place is from the light (which edges are crisp, which come loose). */
  function form(D) {
    const cov = F(), tt = F(), red = F();
    each(D, (i, f, t, r, a) => { cov[i] = Math.max(cov[i], a); const u = f.ink === "red" ? 0.35 + 0.5 * t : f.id === "edge" ? 0.75 : t; tt[i] = (f.ring ? u : Math.max(u, smooth(0.8, 1, r) * (0.6 + 0.4 * t))) * a; if (f.ink === "red") red[i] = a; });
    const b = blur(cov, 5), bt = blur(tt, 5), far = F(); for (let i = 0; i < N; i++) far[i] = b[i] > 1e-3 ? bt[i] / b[i] : 0.5;
    const edge = new Float32Array(H2); let last = W2 * 0.5; for (let y = 0; y < H2; y++) { let x = 0; while (x < W2 && cov[y * W2 + x] < 0.5) x++; if (x < W2) last = x; edge[y] = last; }
    // where the last face of the row begins: that is what the wake streams from
    const tail = new Float32Array(H2); last = W2 * 0.6; for (let y = 0; y < H2; y++) { let x = W2 - 1; while (x > 0 && (cov[y * W2 + x] < 0.5 || red[y * W2 + x] > 0.5)) x--; while (x > 0 && cov[y * W2 + x] > 0.5 && red[y * W2 + x] < 0.5) x--; if (x > 0) last = x; tail[y] = last; }
    return { cov, far, red, tail: D.faces.some((f) => f.ring) ? edge : tail };
  }
  /** Drag plates through the strata: shift, hold one line of the exposure, and let the light trail off. */
  function drag(src, K, { split = 0, smear = 1, gain = 0.9, right = 0.5 } = {}) {
    const out = F(), row = new Float32Array(W2);
    for (let y = 0; y < H2; y++) {
      const s = K.at(y), o = y * W2;
      if (!s || s.a <= 0) { out.set(src.subarray(o, o + W2), o); continue; }
      const mid = ((s.y0 + s.y1) / 2) * Z, sy = clamp(Math.round(lerp(y, mid, s.hold)), 0, H2 - 1) * W2, dx = Math.round((s.dx + split * s.split) * Z);
      for (let x = 0; x < W2; x++) { const q = x - dx; row[x] = q >= 0 && q < W2 ? src[sy + q] : q >= W2 ? src[sy + W2 - 1] : 0; }
      const len = s.len * smear * Z;
      if (len < 1) { out.set(row, o); continue; }
      const k = Math.exp(-1 / len), kr = Math.exp(-2.2 / len); let acc = 0;
      for (let x = W2 - 1; x >= 0; x--) { acc = Math.max(acc * k, lerp(row[x], acc, Math.min(0.96, k))); out[o + x] = Math.max(row[x], acc * gain); }
      if (right) { acc = 0; for (let x = 0; x < W2; x++) { acc = lerp(row[x], acc, kr); out[o + x] = Math.max(out[o + x], acc * right); } }
    }
    return out;
  }
  /** Red that has bled out of its own face and is carried down the wake, a pool per stratum. */
  function carried(K, M) {
    const out = F();
    for (let y = 0; y < H2; y++) { const s = K.at(y); if (!s || !s.carry) continue; const m = clamp(Math.round(((s.y0 + s.y1) / 2) * Z), 0, H2 - 1), c = M.tail[m] / Z + lerp(-34, 66, s.u[2]) + s.dx * 0.5, w = 30 + 66 * s.u[3]; for (let x = 0; x < W2; x++) { const d = (x / Z - c) / w; out[y * W2 + x] = s.carry * Math.exp(-Math.pow(Math.abs(d), d < 0 ? 1.8 : 2.8)); } }
    return out;
  }
  function begin(cfg, D, snap) {
    const S = scan(cfg.files), K = strata(cfg, S, snap), M = form(D);
    // a stratum moves only as much as there is object in it, so tips and corners stay where the eye expects them
    for (const s of K.list) { const o = clamp(Math.round(((s.y0 + s.y1) / 2) * Z), 0, H2 - 1) * W2; let n = 0; for (let x = 0; x < W2; x++) n += M.cov[o + x]; s.fit = clamp(n / Z / 190, 0, 1); s.dx *= lerp(0.12, 1, s.fit); s.len *= lerp(0.3, 1, s.fit); s.carry *= smooth(0.4, 0.8, s.fit); }
    return { S, K, M, g: cfg.grit, clear: sanctuary(cfg) }; }

  /** The picture as light, in linear RGB: what the lens sees before any process touches it. */
  function expose(D, pl, C) {
    const L = [F(), F(), F()];
    each(D, (i, f, t, r, a, x, y) => { const q = f.id.charCodeAt(0), n = 0.6 * C.S.noise(t * 9 + q, r * 1.6, q) + 0.4 * C.S.noise(t * 31, r * 1.1, q + 7); const c = NIGHT[f.ink](clamp(night(f, t, r, pl) * (1 + 0.95 * C.g * (n - 0.5)), 0.05, 1)); for (let k = 0; k < 3; k++) L[k][i] = lerp(L[k][i], lin(c[k]), a); });
    return L;
  }
  /** Loose trailing edges: the further from the light, the softer; the lit edges stay cut. */
  function loosen(p, M, amt, sigma) { const b = blur(p, sigma), out = F(); for (let i = 0; i < N; i++) out[i] = lerp(p[i], b[i], clamp(smooth(0.5, 0.95, M.far[i]) * amt, 0, 1)); return out; }

  // ---- OPTICS: long exposure ----------------------------------------------------------------------------------
  function optics(g, D, pl, cfg) {
    const C = begin(cfg, D), { M, K, S, clear } = C, gr = C.g;
    let L = expose(D, pl, C).map((p) => loosen(p, M, 0.45 + 0.75 * gr, 4 + 9 * gr));
    // the subject moved while the shutter was open: a weak second exposure, back along its path
    L = L.map((p, k) => { const b = blur(p, 7), out = F(), ox = Math.round(cfg.drift[0] * gr * Z), oy = Math.round(cfg.drift[1] * gr * Z); for (let y = 0; y < H2; y++) { const comb = Z * (gr * 2.5 * (S.noise(y / 9, 2.5, 31) - 0.5) * smooth(80 * Z, 420 * Z, y)), c0 = Math.floor(comb), c1 = comb - c0; for (let x = 0; x < W2; x++) { const a = x - c0, q = x - ox, w = y - oy; out[y * W2 + x] = (a >= 1 && a < W2 ? lerp(p[y * W2 + a], p[y * W2 + a - 1], c1) : 0) + (q >= 0 && q < W2 && w >= 0 ? 0.24 * gr * [0.62, 0.36, 1][k] * b[w * W2 + q] * (1 - M.cov[y * W2 + x]) : 0); } } return out; });
    const pool = carried(K, M);
    L = L.map((p, k) => { const o = drag(p, K, { split: [-1, 0, 1][k], smear: [0.85, 0.6, 1.2][k], gain: 0.95, right: 0.7 }), tint = [0.95, 0.012, 0.16][k]; for (let i = 0; i < N; i++) if (pool[i]) o[i] = lerp(o[i], o[i] * 0.45 + tint, pool[i] * 0.85); return o; });
    // halation: light goes through the film, bounces off the back and comes up again, redder the further it went
    const near = L.map((p) => blur(p, 5)), wide = L.map((p) => blur(p, 20)), air = L.map((p) => blur(p, 62)), px = F3(), [nx, ny] = cfg.tip;
    for (let i = 0; i < N; i++) { wide[2][i] += 0.24 * wide[0][i]; }
    const A = [0.24, 0.2, 0.26], B = [0.42, 0.17, 0.36], E = [0.16, 0.08, 0.34];
    for (let y = 0; y < H2; y++) {
      const s = K.at(y), line = 1 + gr * (s ? s.a : 0) * 0.34 * (S.noise(y * 0.31, 3.3, 8) - 0.5) + 0.05 * gr * (S.noise(y * 0.5, 1, 4) - 0.5);
      for (let x = 0; x < W2; x++) {
        const i = y * W2 + x, keep = clear(x, y, 130), d = Math.hypot(x / Z - nx, y / Z - ny), hot = gr * (0.75 * Math.exp(-Math.pow(d / 15, 2)) + 0.22 * Math.exp(-d / 26));
        const rb = 1 - 0.75 * L[0][i] / (L[0][i] + 2 * L[2][i] + 0.03), v = [0, 1, 2].map((k) => ((L[k][i] * line + gr * (k === 2 ? rb : 1) * (A[k] * near[k][i] + B[k] * wide[k][i] + E[k] * air[k][i])) + hot * [0.86, 0.95, 1][k]) * lerp(0.04, 1, keep) + [0.0004, 0.0005, 0.0007][k]);
        const lum = clamp(Math.sqrt(v[0] * 0.4 + v[1] * 0.45 + v[2] * 0.15), 0, 1), clump = hash(x, y, 3) * 0.5 + hash(x >> 1, y >> 1, 5) * 0.9 + hash((x + 1) >> 2, (y + 2) >> 2, 9) * 0.6 - 1, amp = (3 + 58 * gr * Math.sqrt(lum) * (1.12 - lum)) * lerp(0.6, 1, keep);
        for (let k = 0; k < 3; k++) { const e = v[k] / (1 + 0.16 * v[k]); px[i * 3 + k] = clamp(Math.pow(e, 1 / 2.2) * 255 + clump * amp * (k === 1 ? 0.92 : 1), 0, 255); }
      }
    }
    flush(g, px);
  }
  const F3 = () => new Float32Array(N * 3);

  // ---- dots ---------------------------------------------------------------------------------------------------
  /** One dot. cut(i) says how much of the mask applies; wobble makes an inked dot less than round. */
  function dot(px, X, Y, R, c, a0, mask, cut, wob = 0, seed = 0) {
    for (let y = Math.floor(Y - R - 2); y <= Y + R + 2; y++) for (let x = Math.floor(X - R - 2); x <= X + R + 2; x++) {
      if (x < 0 || y < 0 || x >= W2 || y >= H2) continue;
      const i = y * W2 + x, dx = x + 0.5 - X, dy = y + 0.5 - Y, rr = wob ? R * (1 + wob * Math.sin(3 * Math.atan2(dy, dx) + seed * 6.3)) : R;
      const a = clamp(rr + 0.5 - Math.hypot(dx, dy), 0, 1) * a0 * lerp(1, mask[i], cut);
      if (a > 0) for (let k = 0; k < 3; k++) px[i * 3 + k] = lerp(px[i * 3 + k], c[k], a);
    }
  }

  // ---- OBSIDIAN: the light no longer fits behind the metal -------------------------------------------------------
  function obsidian(g, D, pl, cfg) {
    const pitch = 7, C = begin(cfg, D, pitch), { M, K, S, clear } = C, gr = C.g, px = field(rgb("#07080B"));
    let L = expose(D, pl, C).map((p) => loosen(p, M, 0.7 * gr, 7)); const pool = carried(K, M);
    L = L.map((p, k) => { const o = drag(p, K, { split: [-1.1, 0, 1.1][k], smear: [0.95, 0.7, 1.15][k], gain: 0.92, right: 0.6 }), t = [1.25, 0.03, 0.1][k]; for (let i = 0; i < N; i++) if (pool[i]) o[i] = lerp(o[i], o[i] * 0.3 + t, pool[i] * 0.95); return o; });
    const mask = drag(M.cov, K, { smear: 0 }), spill = L.map((p) => blur(p, 9 + 7 * gr)), near = L.map((p) => blur(p, 3.2));
    // the haze between the holes: metal catching light
    for (let i = 0; i < N; i++) { const kx = clear(i % W2, (i / W2) | 0, 130); for (let k = 0; k < 3; k++) px[i * 3 + k] += 255 * Math.pow(spill[k][i] * [0.08, 0.06, 0.13][k] * gr * kx, 1 / 1.7) * 0.7; }
    for (let cy = 0; cy < H / pitch; cy++) for (let cx = 0; cx < W / pitch; cx++) {
      const X = (cx + 0.5) * pitch, Y = (cy + 0.5) * pitch, i = Math.floor(Y * Z) * W2 + Math.floor(X * Z), keep = clear(X * Z, Y * Z, 120), s = K.at(Y * Z), inside = mask[i];
      const h1 = hash(cx, cy, 21), h2 = hash(cx, cy, 22), wear = S.fbm(cx / 9, cy / 6, 3);
      let v = [0, 1, 2].map((k) => Math.max(L[k][i], near[k][i] * 0.16 * (1 - inside) * [0.45, 0.8, 1.3][k], spill[k][i] * lerp(0.2, 0.55, gr) * (1 - inside) * (0.1 + 1.2 * wear) * [0.6, 0.7, 1.3][k]));
      let m = Math.max(v[0], v[1], v[2]); const e = Math.pow(m, 1 / 2.2) * keep; if (e < 0.1 + 0.1 * h1) continue;
      let rad = Math.min(3.42, 0.55 + 2.95 * Math.pow(e, 0.85)) * (1 + gr * (0.42 * (wear - 0.5) + 0.26 * (h1 - 0.5)));
      let gain = 1 + gr * 0.8 * (S.noise(cx / 2.3, cy / 2.3, 6) - 0.5);
      const run = hash(Math.floor((cx + ((hash(cy, 5, 24) * 40) | 0)) / 6), cy, 23); if (run < 0.05 * gr) { rad *= 0.62; gain *= 0.45; }   // a tired run in one row
      if (h2 < 0.02 * gr) { rad *= 0.35; gain *= 0.4; }                                                            // dead
      else if (h2 > 1 - 0.045 * gr * m) { rad = Math.min(3.5, rad * 1.2); v = v.map((q) => q + m * 0.5); m *= 1.3; }    // hot, and only where it is already bright
      const c = v.map((q) => clamp(255 * Math.pow((q / m) * Math.pow(m, 0.62) * gain, 1 / 2.2), 0, 255)), loose = clamp(smooth(0.35, 0.8, M.far[i]) * gr * 1.5 + (s ? s.a : 0) + (1 - inside), 0, 1);
      dot(px, X * Z, Y * Z, Math.max(0.6, Math.min(3.5, rad)) * Z, c, keep, mask, 1 - loose);
    }
    flush(g, px);
  }

  // ---- ALABASTER: a screen that has printed too many sheets ---------------------------------------------------------
  function alabaster(g, D, pl, cfg) {
    const p = 8.4, row = p * Math.SQRT1_2, C = begin(cfg, D, row), { M, K, S, clear } = C, gr = C.g, px = field(rgb("#F2F4F6"));
    let ink = F(), red = F(); each(D, (i, f, t, r, a) => { const k = day(f, t, r, pl); if (f.ink === "red") { red[i] = k * a; ink[i] *= 1 - a; } else ink[i] = lerp(ink[i], k, a); });
    ink = drag(loosen(ink, M, gr, 6), K, { gain: 0.85, right: 0.7 }); red = drag(red, K, { split: 1, smear: 0.7, gain: 0.85, right: 0.2 });
    const pool = carried(K, M), mask = drag(M.cov, K, { smear: 0 }), halo = blur(mask, 8 + 8 * gr), dark = rgb("#16324A"), mid = rgb("#4A7F9E"), pale = rgb("#C3CFDA"), hot = rgb("#D3222A");
    const dots = [];
    const R0 = Math.ceil(1500 / p);
    for (let a = -R0; a < R0; a++) for (let b = -R0; b < R0; b++) {
      const X = (a - b) * row, Y = (a + b + 1) * row; if (X < -6 || Y < -6 || X > W + 6 || Y > H + 6) continue;
      const i = clamp(Math.floor(Y * Z), 0, H2 - 1) * W2 + clamp(Math.floor(X * Z), 0, W2 - 1), keep = clear(X * Z, Y * Z, 30); if (keep < 0.3) continue;
      const s = K.at(clamp(Y * Z, 0, H2 - 1)), wear = S.fbm(X / 74, Y / 46, 2), h1 = hash(a, b, 31), h2 = hash(a, b, 32), rough = gr * (wear - 0.5), sw = s ? s.a : 0;
      const kr = Math.max(red[i], pool[i] > 0.45 ? pool[i] : 0), k = clamp(ink[i] * (1 + 0.62 * rough) + 0.16 * rough * (ink[i] > 0.02 ? 1 : 0), 0, 1), isRed = kr > 0.2 && kr > k * 0.75;
      const cut = smooth(0.4, 0.8, M.far[i]) * gr * 1.6 + sw + (mask[i] > 0.5 ? 0 : 1) + 0.3 * (h1 - 0.5) > 0.5 ? 0 : 1; // whole dots, or dots cut by the stencil
      if (isRed) { dots.push([2, X, Y, p * (0.09 + 0.5 * Math.pow(clamp(kr * (1 + 0.5 * rough), 0, 1), 0.72)) * (1 + 0.12 * gr * (h1 - 0.5)), hot, 1, cut, h1]); continue; }
      const drop = h2 < gr * (0.02 + 0.3 * smooth(0.62, 0.85, 1 - wear));
      if (ink[i] > 0.05 && (mask[i] > 0.4 || ink[i] > 0.24)) {
        // three inks from one tone: near black, slate, ghost
        const c = drop ? (k > 0.45 ? mid : pale) : k > lerp(0.3, 0.52, gr) + 0.12 * (h1 - 0.5) ? dark : k > 0.2 * gr ? mid : pale, up = c === dark ? 0 : gr * (c === mid ? 0.1 : 0.16);
        dots.push([c === dark ? 1 : 0, X, Y, p * (0.09 + up + 0.5 * Math.pow(k, 0.72)) * (1 + 0.16 * gr * (h1 - 0.5)) * (drop ? 0.92 : 1), c, 1, cut, h1]);
      } else { const gk = halo[i] * keep * (0.4 + 1.2 * wear) * gr; if (gk > 0.09 + 0.2 * h1) dots.push([0, X, Y, p * (0.14 + 0.3 * Math.min(1, gk * 1.4)), pale, 1, 0, h1]); }
    }
    dots.sort((a, b) => a[0] - b[0]);
    for (const [, X, Y, R, c, a, cut, seed] of dots) dot(px, X * Z, Y * Z, R * Z, c, a, mask, cut, 0.05 * gr, seed);
    // the squeegee: pinholes and dry patches, worse where the scan's short files gather
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) { const i = y * W2 + x; if (px[i * 3] > 215) continue; const dry = S.fbm(x / 210, y / 40, 12), h = hash(x >> 1, y >> 1, 41) * 0.6 + hash(x, y, 42) * 0.4, a = gr * smooth(0.5, 0.86, dry) * smooth(0.6, 0.72, h); if (a > 0) for (let k = 0; k < 3; k++) px[i * 3 + k] = lerp(px[i * 3 + k], [242, 244, 246][k], a * 0.85); }
    flush(g, px);
  }

  // ---- RISO: three drums, none of them quite true --------------------------------------------------------------------
  function riso(g, D, pl, cfg) {
    const C = begin(cfg, D), { M, K, S, clear } = C, gr = C.g, paper = [246, 243, 235], blueInk = [30, 66, 112], redInk = [198, 44, 36], aquaInk = [172, 208, 210];
    let blue = F(), red = F(); const MX = -3 - 3 * gr, MY = 3 + 2 * gr;
    each(D, (i, f, t, r, a, x, y) => {
      let k;
      if (f.id === "wing") k = 1.12 - 1.02 * Math.pow(t, 1.1); else if (f.id === "inner") k = 0.12 + 1.0 * t; else if (f.id === "keel") k = 1.15 - 1.02 * Math.pow(t, 1.15);
      else if (f.ring) k = 1.15 - 1.05 * t; else if (f.blade) k = 0.15 + 1.0 * t; else if (f.id === "edge") k = 1.1; else k = 1.12 - 0.42 * smooth(0.35, 1, t);
      if (f.ink === "red") { const j = i + Math.round(MY * Z) * W2 + Math.round(MX * Z); red[j] = k * a; blue[i] *= 1 - a; } else blue[i] = lerp(blue[i], k * (1 + 0.16 * gr * (1 - k * 0.4)), a);
    });
    const loose = (q) => loosen(q, M, 1.1 * gr, 5 + 8 * gr);
    const base = loosen(M.cov, M, 1, 6 + 10 * gr);
    blue = drag(loose(blue), K, { gain: 0.8, right: 0.8 }); red = drag(red, K, { split: 1.6, smear: 0.5, gain: 0.8, right: 0.2 });
    const aqua = drag(blur(base, 3), K, { split: -2.4, smear: 1.5, gain: 0.95, right: 0.9 }), pool = carried(K, M), px = field(paper);
    const ox = Math.round((5 + 7 * gr) * Z), oy = Math.round((3 + 5 * gr) * Z);
    for (let y = 0; y < H2; y++) {
      const s = K.at(y), sw = s ? s.a : 0, seam = s && s.y1 - s.y0 > 16 && y - Math.round(s.y0 * Z) < 2 ? sw : 0;
      const band = gr * (0.34 * (S.noise(y / 46, 0.5, 15) - 0.5) + 0.22 * (S.noise(y / 7, 0.5, 16) - 0.5) + 0.2 * (S.noise(y / 2, 0.5, 17) - 0.5));  // rollers
      for (let x = 0; x < W2; x++) {
        const i = y * W2 + x, keep = clear(x, y, 50), cloud = S.fbm(x / 170, y / 120, 18) - 0.5, fibre = S.noise(x / 13 + y / 21, y / 3.2 - x / 9, 19) - 0.5;
        const th = smooth(0, 1, hash(x, y, 11) * 0.42 + hash(x >> 1, y >> 1, 13) * 0.58), th2 = smooth(0, 1, hash(x, y, 51) * 0.42 + hash(x >> 1, y >> 1, 53) * 0.58);
        const wob = band + gr * (0.62 * cloud + 0.34 * fibre), press = (k0, t, amt, k = k0 * keep) => (k <= 0.004 ? 0 : clamp((k + wob * amt * Math.min(1, k * 2.5) - t * 0.98 - 0.02) * 6 + 0.5 * smooth(0, 0.1, k), 0, 1));
        const pr = pool[i] * 1.25, kb = blue[i] * (1 - 0.8 * smooth(0.25, 0.8, pool[i])), b = press(kb, th, 1) * (1 - seam * 0.6);
        const r = press(Math.max(red[i], pr), th2, 0.75), j = i - ox - oy * W2, ak = (j >= 0 && x >= ox ? aqua[j] : 0) * Math.pow(gr, 0.6) * 1.05, a = press(ak, hash(x, y, 61) * 0.5 + hash(x >> 1, y >> 1, 63) * 0.5, 0.8) * 0.92;
        const tooth = hash(x, y, 17) > 0.975 - 0.05 * gr ? 0.5 : 1, mott = 1 - (0.05 + 0.13 * gr) * hash(x >> 1, y >> 1, 23) - 0.1 * gr * hash(x >> 2, y >> 2, 24), w = (hash(x >> 1, y >> 1, 7) - 0.5) * (2.4 + 5 * gr) + fibre * 5 * gr;
        for (let k = 0; k < 3; k++) { let v = paper[k] + w; v = lerp(v, (v * aquaInk[k]) / 246, a * mott); v = lerp(v, blueInk[k] * lerp(1, 0.96, a), b * mott * tooth); v = lerp(v, b > 0.5 ? [62, 20, 40][k] : redInk[k], r * lerp(1, mott, 0.35) * tooth); px[i * 3 + k] = clamp(v, 0, 255); }
      }
    }
    flush(g, px);
  }

  // ---- CONTOUR: one survey of a country in the shape of the thing ---------------------------------------------------------
  /** Distance to the edge of a mask, in sheet pixels, on the 1x grid (positive inside). */
  function sdf(cov) {
    const inf = 1e9, one = (sel) => {
      const d = new Float64Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) d[y * W + x] = sel(cov[y * Z * W2 + x * Z]) ? 0 : inf;
      const pass = (n, get, set) => { const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1); for (let q = 0; q < n; q++) f[q] = get(q); let k = 0; v[0] = 0; z[0] = -inf; z[1] = inf; for (let q = 1; q < n; q++) { let s; do { const r = v[k]; s = (f[q] + q * q - f[r] - r * r) / (2 * q - 2 * r); } while (s <= z[k] && --k > -1); k++; v[k] = q; z[k] = s; z[k + 1] = inf; } k = 0; for (let q = 0; q < n; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) * (q - v[k]) + f[v[k]]); } };
      for (let x = 0; x < W; x++) pass(H, (q) => d[q * W + x], (q, v) => (d[q * W + x] = v)); for (let y = 0; y < H; y++) pass(W, (q) => d[y * W + q], (q, v) => (d[y * W + q] = v)); return d;
    };
    const o = one((a) => a >= 0.5), n = one((a) => a < 0.5), out = new Float32Array(W * H); for (let i = 0; i < out.length; i++) out[i] = Math.sqrt(n[i]) - Math.sqrt(o[i]); box(out, W, H, 1, -1e9); box(out, W, H, 1, -1e9); return out;
  }
  const bil = (a, x, y) => { x = clamp(x, 0, W - 1.001); y = clamp(y, 0, H - 1.001); const i = x | 0, j = y | 0, u = x - i, v = y - j, o = j * W + i; return lerp(lerp(a[o], a[o + 1], u), lerp(a[o + W], a[o + W + 1], u), v); };
  function contour(g, D, pl, cfg) {
    const C = begin(cfg, D), { M, K, S, clear } = C, gr = C.g, px = field(rgb("#07090D"));
    // the shear is a slope, not a cut: lines bunch where two strata meet
    const dx = new Float32Array(H2), sw = new Float32Array(H2); for (let y = 0; y < H2; y++) { const s = K.at(y); dx[y] = s ? s.dx * lerp(0.62, 0.85, smooth(0.45, 1, gr)) : 0; sw[y] = s ? s.a : 0; }
    const soften = (a, r) => { for (let k = 0; k < 2; k++) { const b = a.slice(); for (let y = 0; y < H2; y++) { let s = 0; for (let q = -r; q <= r; q++) s += b[clamp(y + q, 0, H2 - 1)]; a[y] = s / (2 * r + 1); } } }; soften(dx, 9); soften(sw, 14);
    // fingers of land that the wake pulls out to the left of the hull, one for each long stratum
    const noRed = (s) => { for (let y = s.y0 * Z - 16; y < s.y1 * Z + 16; y += 8) for (let x = 0; x < W2; x += 4) if (M.red[clamp(y | 0, 0, H2 - 1) * W2 + x]) return false; return true; };
    const fingers = K.list.filter((s) => s.len > 16 && s.y1 - s.y0 > 7 && noRed(s)).map((s) => { const m = (s.y0 + s.y1) / 2, e = M.tail[clamp(Math.round(m * Z), 0, H2 - 1)] / Z + s.dx * 0.85; return { m, r: Math.max(5, (s.y1 - s.y0) * 0.42), a: e - s.len * 1.15, b: e + 40, hot: s.carry }; });
    const finger = (X, Y, f) => { const qx = X < f.a + f.r ? X - f.a - f.r : X > f.b ? X - f.b : 0; return f.r - Math.hypot(qx, (Y - f.m) * 0.9); };
    const smax = (a, b, k) => { const h = clamp(0.5 + (0.5 * (a - b)) / k, 0, 1); return lerp(b, a, h) + k * h * (1 - h); };
    const pools = K.list.filter((s) => s.carry && s.y1 - s.y0 > 14).map((s) => { const m = (s.y0 + s.y1) / 2; return [M.tail[clamp(Math.round(m * Z), 0, H2 - 1)] / Z + lerp(-20, 70, s.u[2]) + s.dx * 0.6, m, 26 + 50 * s.u[3], Math.max(9, (s.y1 - s.y0) * 0.8)]; });
    const plot = (d, far, opt) => {
      const flow = (X, Y) => { if (!opt.at) return [X / 80, Y / 80]; const [t, q] = opt.at(X, Y); return [t * opt.across, q * 1.9]; };
      const V = new Float32Array(N).fill(-99), HOT = opt.pools ? F() : null;
      for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
        const X = x / Z, Y = y / Z, n1 = S.fbm(X / 88, Y / 62, opt.seed) - 0.5, n2 = S.fbm(X / 66, Y / 90, opt.seed + 40) - 0.5, wp = 46 * gr * (0.5 + sw[y]);
        const sh = dx[y] * (0.55 + 0.9 * S.noise(X / 130, Y / 46, 25)), lead = bil(d, X - sh, Y); if (lead < -90 && !opt.pools) continue;
        const inner = smooth(0, 24, lead); let s = bil(d, X - sh + n1 * wp * inner, Y + n2 * wp * 0.7 * inner);
        if (opt.pools && sw[y] > 0) for (const f of fingers) if (Math.abs(Y - f.m) < f.r + 40) s = smax(s, finger(X + n1 * 70, Y + n2 * 30, f), 9);
        const i = y * W2 + x, fx = clamp(x - sh * Z, 0, W2 - 1.001), fi = y * W2 + (fx | 0), fr = lerp(far[fi], far[fi + 1], fx % 1);
        // near the light the ground climbs at once and the lines pack; on the far side it is a long slope
        const [p, q] = flow(clamp(X - dx[y], 0, W), Y), w = lerp(4.6, 15, smooth(0.12, 0.8, fr)) * lerp(1, 1.4, sw[y]), amp = gr * smooth(3, 46, s) * opt.relief * (1 + 0.5 * sw[y]);
        V[i] = s > 0 ? opt.c * Math.log(1 + s / w) + amp * ((S.noise(p + n1 * 0.8, q, opt.seed + 3) - 0.5) * 6 + (S.noise(p * 2.3, q * 2.3 + n2, opt.seed + 6) - 0.5) * 1.5) + 0.5 : opt.min > 0 ? 0.5 + s / 7 : 0.5 - 2.3 * Math.log(1 - s / 7) + gr * smooth(0, 30, -s) * (S.noise(X / 60, Y / 60, 77) - 0.5) * 1.6;
        if (HOT) { let h = 0; for (const [cx, cy, rx, ry] of pools) { const q = Math.hypot((X - cx + n1 * 60) / rx, (Y - cy + n2 * 24) / ry); if (q < 1.6) h = Math.max(h, 1 - q); } HOT[i] = h; }
      }
      const lo = opt.lo, hi = opt.hi, top = opt.c * Math.log(1 + 90 / 6);
      for (let y = 1; y < H2 - 1; y++) for (let x = 1; x < W2 - 1; x++) {
        const i = y * W2 + x, v = V[i]; if (v < opt.min) continue;
        const gx = (V[i + 1] - V[i - 1]) / 2, gy = (V[i + W2] - V[i - W2]) / 2, grad = Math.hypot(gx, gy) * Z + 1e-5, k = Math.round(v); if (k < opt.min || (opt.onlyOut && k > 0)) continue;
        const X = x / Z, Y = y / Z, rel = clamp(k / top, 0, 1), out = k < 1, index = ((k % 4) + 4) % 4 === 1;                      // every fourth line is an index line, as on a survey sheet
        const press = 0.62 + 0.85 * S.noise(X / 47 + k * 3.1, Y / 47, 60 + (k & 7)), wide = (out ? 0.75 : index ? 2.05 : 1.15) * press * opt.w;
        const dist = Math.abs(v - k) / grad, gap = smooth(0.8 - 0.1 * gr, 0.84 - 0.1 * gr, S.noise(X / 17 + k * 5.7, Y / 17 + k * 2.3, 90 + (k & 3))) * (index ? 0.45 : 0.95) * gr * smooth(0.0, 0.14, bil(d, X, Y) > 14 || out ? 1 : 0);
        const crowd = smooth(0.7, 2.2, 1 / grad), a = clamp((wide / 2 - dist) * Z + 0.5, 0, 1) * lerp(0.45, 1, crowd) * (1 - gap) * (out ? Math.max(0, 0.42 + 0.1 * (k - 1)) : 0.74 + 0.26 * rel + (index ? 0.12 : 0)) * clear(x, y, 40); if (a <= 0) continue;
        const hot = HOT && !out ? smooth(0.06, 0.3, HOT[i]) : 0, near = 1 - smooth(0.05, 0.5, far[y * W2 + clamp(Math.round(x - dx[y] * Z), 0, W2 - 1)]); // lit edge burns whiter
        const c = [0, 1, 2].map((q) => lerp(lerp(lo[q], hi[q], clamp(out ? 0 : 0.12 * rel + 0.75 * near * (1 - smooth(0.2, 0.75, rel)) + (index ? 0.26 : 0), 0, 1)), [255, 48, 66][q], hot));
        for (let q = 0; q < 3; q++) px[i * 3 + q] = lerp(px[i * 3 + q], c[q], Math.min(1, a));
      }
    };
    const cold = D.faces.filter((f) => f.ink !== "red"), hotF = D.faces.find((f) => f.ink === "red");
    const all = sdf(M.cov); plot(all, M.far, { seed: 1, c: 3, relief: 0, lo: rgb("#3B6188"), hi: rgb("#5E8DB8"), min: -1 - Math.round(2 * gr), w: 1, onlyOut: true });
    cold.forEach((f, n) => plot(sdf(visible(f, D)), M.far, { at: f.ring ? null : f.at, across: { wing: 3.6, inner: 2.4, keel: 3.4 }[f.id] || 2, seed: 3 + n * 13, c: { wing: 5.4, inner: 3.8, keel: 5.2, bow: 4.6, blade: 3, edge: 2.4 }[f.id] || 3, relief: { edge: 0.4, blade: 0.7 }[f.id] || 1, lo: rgb(f.ink === "violet" ? "#5C86C4" : "#4E92CC"), hi: rgb("#EAF7FF"), min: 1, w: 1.45, pools: f.id === cfg.wake.face }));
    plot(sdf(visible(hotF, D)), M.far, { at: hotF.at, across: 2.2, seed: 71, c: 4.2, relief: 0.75, lo: rgb("#FF2A40"), hi: rgb("#FF8C88"), min: 1, w: 1.8 });
    flush(g, px);
    const copy = new OffscreenCanvas(W2, H2); copy.getContext("2d").drawImage(g.canvas, 0, 0);
    g.save(); g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.3 + 0.25 * gr; g.filter = "blur(9px)"; g.drawImage(copy, 0, 0); g.globalAlpha = 0.14 * gr; g.filter = "blur(34px)"; g.drawImage(copy, 0, 0); g.restore();
  }

  window.GRIT = { obsidian, alabaster, optics, riso, contour };
})();
