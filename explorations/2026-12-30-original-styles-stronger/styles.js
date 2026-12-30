// Five print styles, one drawing. Adapted from luminous-page.js (palettes, tone, grain, tracked type);
// the tearing, the labels, the halos and the text sanctuary are gone.
(function () {
  "use strict";
  const W = 840, H = 1190, Z = 2, W2 = W * Z, H2 = H * Z;
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hash = (x, y, s) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const ramp = (stops) => { const s = stops.map(([p, h]) => [p, rgb(h)]); return (v) => { v = clamp(v, 0, 1); let i = 1; while (i < s.length - 1 && v > s[i][0]) i++; const [a, ca] = s[i - 1], [b, cb] = s[i]; const t = clamp((v - a) / (b - a), 0, 1); return [0, 1, 2].map((k) => lerp(ca[k], cb[k], t)); }; };

  // ---- the raster of the drawing: per face, coverage at 2x and the t/r lookup -------------------------------
  function pathOf(f) { const p = new Path2D(); p.addPath(new Path2D(f.d), f.matrix ? new DOMMatrix(f.matrix) : undefined); return p; }
  function coverage(f, dx = 0, dy = 0, grow = 0) {
    const c = new OffscreenCanvas(W2, H2), g = c.getContext("2d", { willReadFrequently: true });
    g.setTransform(Z, 0, 0, Z, dx * Z, dy * Z); g.fill(pathOf(f), "evenodd");
    if (grow) { g.globalCompositeOperation = grow < 0 ? "destination-out" : "source-over"; g.lineWidth = Math.abs(grow) * 2; g.stroke(pathOf(f)); }
    const d = g.getImageData(0, 0, W2, H2).data, out = new Float32Array(W2 * H2);
    for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] / 255;
    return out;
  }
  /** What of a face can be seen once the faces lying on top of it are taken away. */
  function visible(f, D, trap = 0) {
    const cov = coverage(f);
    for (const id of f.under || []) {
      const c = coverage(D.faces.find((x) => x.id === id), 0, 0, -trap);
      for (let i = 0; i < cov.length; i++) cov[i] *= 1 - c[i];
    }
    return cov;
  }
  function bounds(cov) { let a = W2, b = H2, c = 0, d = 0; for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) if (cov[y * W2 + x] > 0) { if (x < a) a = x; if (x > c) c = x; if (y < b) b = y; if (y > d) d = y; } return [a, b, c, d]; }

  // Real data: every folder is one pleat across a face, as wide as its share of the lines, a touch lighter or darker.
  function pleats(areas) {
    const tot = areas.reduce((s, a) => s + Math.sqrt(a[1]), 0); let p = 0;
    const e = areas.map(([n, l]) => { p += Math.sqrt(l) / tot; let h = 7; for (const c of n) h = (h * 31 + c.charCodeAt(0)) >>> 0; return [p, (h % 1000) / 500 - 1]; });
    return (t) => { for (const [q, v] of e) if (t <= q) return v; return 0; };
  }

  // Night light: a hard lit edge that falls through colour into the dark. One recipe for every face.
  function night(f, t, r, pl) {
    let L;
    if (f.id === "fold") L = 0.54 + 0.36 * Math.exp(-Math.pow((t - 0.3) / 0.13, 2)) - 0.2 * smooth(0.45, 1, t) + 0.04;
    else if (f.id === "collar") L = 0.44 + 0.44 * Math.exp(-Math.pow((t - 0.27) / 0.13, 2)) - 0.26 * smooth(0.45, 1, t);
    else if (f.ring) L = 0.95 * Math.pow(1 - t, 1.5) + 0.02 + 0.34 * Math.exp(-Math.pow((t - 0.62) / 0.09, 2));
    else if (f.blade) L = 0.95 * Math.exp(-t / 0.13) + 0.5 * Math.pow(1 - t, 1.2) + 0.03;
    else if (f.id === "inner") L = 0.24 * Math.exp(-t / 0.1) + 0.56 * Math.pow(1 - t, 1.3);
    else if (f.id === "keel") L = 0.4 * Math.exp(-t / 0.1) + 0.76 * Math.pow(1 - t, 0.85) + 0.02;
    else L = 0.42 * Math.exp(-t / 0.1) + 0.82 * Math.pow(1 - t, 1.05);
    return clamp(L * (1 + (f.ring ? 0.03 : 0.07) * pl(t)), 0.13, 1);
  }
  const NIGHT = {
    ice: ramp([[0, "#070B1C"], [0.12, "#0D2358"], [0.32, "#1A55BE"], [0.56, "#3FA8F2"], [0.8, "#A6E3FF"], [1, "#F6FCFF"]]),
    deep: ramp([[0, "#060918"], [0.12, "#0B1C4C"], [0.32, "#163F9C"], [0.56, "#2C7CDC"], [0.8, "#8ACBFF"], [1, "#EAF8FF"]]),
    violet: ramp([[0, "#0A0618"], [0.12, "#1E0F58"], [0.32, "#4825B4"], [0.56, "#7E5DF4"], [0.8, "#BDB6FF"], [1, "#F0F2FF"]]),
    red: ramp([[0, "#22030A"], [0.12, "#5E0416"], [0.32, "#C60B26"], [0.56, "#FF2438"], [0.8, "#FF6E6C"], [1, "#FFC9C0"]]),
  };

  // ---- type ----------------------------------------------------------------------------------------------
  function tracked(g, s, x, y, tr) { for (const ch of s) { g.fillText(ch, x, y); x += g.measureText(ch).width + (ch === " " ? tr * 0.72 : tr); } return x; }
  function words(g, cfg, ink, quiet) {
    const { size, x, base, lines } = cfg.type, lh = Math.round(size * 1.0);
    g.save(); g.setTransform(Z, 0, 0, Z, 0, 0); g.textBaseline = "alphabetic";
    g.font = '400 13px "Commit Mono"'; g.fillStyle = quiet; g.fillText(cfg.small, x + 2, base);
    g.font = `600 ${size}px "Inter Display"`; g.fillStyle = ink;
    const right = lines.map((l, i) => tracked(g, l, x, base - 40 - (lines.length - 1 - i) * lh, -size * 0.034));
    g.restore(); return right;
  }

  // ---- OBSIDIAN: light behind perforated metal ----------------------------------------------------------------
  function obsidian(g, D, pl) {
    const ground = rgb("#07080B"), pitch = 7, px = field(ground);
    for (const f of D.faces) {
      const cov = visible(f, D), [x0, y0, x1, y1] = bounds(cov), col = NIGHT[f.ink];
      for (let cy = Math.floor(y0 / Z / pitch); cy <= y1 / Z / pitch; cy++) for (let cx = Math.floor(x0 / Z / pitch); cx <= x1 / Z / pitch; cx++) {
        const X = (cx + 0.5) * pitch, Y = (cy + 0.5) * pitch, [t, r] = f.at(X, Y), L = night(f, clamp(t, 0, 1), clamp(r, 0, 1), pl);
        const rad = Math.min(3.42, 0.72 + (f.ink === "red" ? 3.1 : 2.8) * Math.pow(L, 0.62)), c = col(0.16 + 0.84 * L);
        stamp(px, cov, X * Z, Y * Z, rad * Z, c, f.ring && ((x, y) => Math.abs(f.at(x / Z, y / Z)[0] - t) < 0.5));
      }
    }
    flush(g, px);
  }
  function stamp(px, cov, X, Y, R, c, same) {
    let all = 0, inside = 0; // a hole that the cut leaves less than a quarter of is not punched at all
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { if (x * x + y * y > R * R) continue; const xx = Math.floor(X + x), yy = Math.floor(Y + y); all++; if (xx >= 0 && yy >= 0 && xx < W2 && yy < H2) inside += cov[yy * W2 + xx]; }
    if (inside < all * 0.25) return;
    for (let y = Math.floor(Y - R - 1); y <= Y + R + 1; y++) for (let x = Math.floor(X - R - 1); x <= X + R + 1; x++) {
      if (x < 0 || y < 0 || x >= W2 || y >= H2) continue;
      const i = y * W2 + x, a = clamp(R + 0.5 - Math.hypot(x + 0.5 - X, y + 0.5 - Y), 0, 1) * cov[i];
      if (a > 0 && (!same || same(x, y))) for (let k = 0; k < 3; k++) px[i * 3 + k] = lerp(px[i * 3 + k], c[k], a);
    }
  }
  function field(c) { const a = new Float32Array(W2 * H2 * 3); for (let i = 0; i < a.length; i += 3) { a[i] = c[0]; a[i + 1] = c[1]; a[i + 2] = c[2]; } return a; }
  function flush(g, px) { const im = g.createImageData(W2, H2), d = im.data; for (let i = 0; i < W2 * H2; i++) { d[i * 4] = px[i * 3]; d[i * 4 + 1] = px[i * 3 + 1]; d[i * 4 + 2] = px[i * 3 + 2]; d[i * 4 + 3] = 255; } g.putImageData(im, 0, 0); }

  // ---- ALABASTER: a real halftone, two inks, daylight ----------------------------------------------------------
  function day(f, t, r, pl) {
    let k;
    if (f.id === "wing") k = 1 - 0.9 * Math.pow(t, 0.92);
    else if (f.id === "inner") k = 0.1 + 0.66 * Math.pow(t, 1.3);
    else if (f.id === "keel") k = 1.04 - 0.92 * Math.pow(t, 0.95);
    else if (f.id === "fold") k = 0.98 - 0.3 * smooth(0.3, 1, t);
    else if (f.id === "collar") k = 0.98 - 0.2 * t;
    else if (f.ring) k = 0.98 - 0.9 * Math.pow(t, 0.75);
    else if (f.blade) k = 0.1 + 0.6 * Math.pow(t, 0.8);
    else k = 1 - 0.35 * t;
    return clamp(k * (1 + 0.05 * pl(t)), 0.04, 1);
  }
  function alabaster(g, D, pl) {
    const px = field(rgb("#F2F4F6")), slate = rgb("#16324A"), red = rgb("#D3222A"), p = 8.4 * Z, a = Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a);
    for (const f of D.faces) {
      const cov = visible(f, D), [x0, y0, x1, y1] = bounds(cov), c = f.ink === "red" ? red : slate;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W2 + x; if (!cov[i]) continue;
        const u = (x * ca + y * sa) / p, v = (-x * sa + y * ca) / p, cu = Math.floor(u) + 0.5, cv = Math.floor(v) + 0.5;
        let best = -1; const tp = f.ring ? f.at(x / Z, y / Z)[0] : 0;
        for (const [m, n] of [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const U = cu + m, V = cv + n, X = (U * ca - V * sa) * p, Y = (U * sa + V * ca) * p, [t, r] = f.at(X / Z, Y / Z);
          if (f.ring && Math.abs(t - tp) > 0.5) continue;
          const k = day(f, clamp(t, 0, 1), clamp(r, 0, 1), pl), R = p * (0.09 + 0.5 * Math.pow(k, 0.72));
          best = Math.max(best, R + 0.5 - Math.hypot(x - X, y - Y));
        }
        const ink = clamp(best, 0, 1) * cov[i];
        for (let k = 0; k < 3; k++) px[i * 3 + k] = lerp(px[i * 3 + k], c[k], ink);
      }
    }
    flush(g, px);
    g.save(); g.setTransform(Z, 0, 0, Z, 0, 0); g.miterLimit = 30;
    for (const f of D.faces) { const p = pathOf(f); g.save(); g.clip(p, "evenodd"); for (const id of f.under || []) { const q = new Path2D(); q.rect(0, 0, W, H); q.addPath(pathOf(D.faces.find((x) => x.id === id))); g.clip(q, "evenodd"); } g.lineWidth = 2.6; g.strokeStyle = f.ink === "red" ? "#D3222A" : "#16324A"; g.stroke(p); g.restore(); }
    g.restore();
  }

  // ---- OPTICS: darkroom light, one refraction ------------------------------------------------------------------
  function optics(g, D, pl, cfg) {
    const N = 25, ground = rgb("#050608"), lit = new Float32Array(W2 * H2 * 3);
    const lin = (v) => Math.pow(v / 255, 2.2);
    for (const f of D.faces) {
      const cov = visible(f, D), [x0, y0, x1, y1] = bounds(cov), col = NIGHT[f.ink];
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W2 + x; if (!cov[i]) continue;
        const [t, r] = f.at((x + 0.5) / Z, (y + 0.5) / Z), c0 = col(night(f, clamp(t, 0, 1), clamp(r, 0, 1), pl));
        let c = c0; if (f.ring && (t < 0.004 || t > 0.996)) { c = [0, 0, 0]; for (let q = 0; q < 16; q++) { const u = f.at((x + (q % 4) / 4 + 0.125) / Z, (y + (q >> 2) / 4 + 0.125) / Z), v = col(night(f, u[0], u[1], pl)); for (let k = 0; k < 3; k++) c[k] += v[k] / 16; } }
        for (let k = 0; k < 3; k++) lit[i * 3 + k] = lerp(lit[i * 3 + k], lin(c[k]), cov[i]);
      }
    }
    // spectrum: N wavelengths, each with its own bend; weights sum to white
    const bands = []; const sum = [0, 0, 0];
    for (let n = 0; n < N; n++) { const q = n / (N - 1); const w = [Math.exp(-Math.pow((q - 0.08) / 0.24, 2)), Math.exp(-Math.pow((q - 0.5) / 0.22, 2)), Math.exp(-Math.pow((q - 0.92) / 0.24, 2))]; w.forEach((v, k) => (sum[k] += v)); bands.push([q - 0.5, w]); }
    const px = new Float32Array(W2 * H2 * 3);
    for (let y = 0; y < H2; y++) {
      const s = cfg.slices.find((s) => y >= s.y0 * Z && y < s.y1 * Z), shift = s ? s.dx * Z : 0, disp = (s ? cfg.disp : 1.2) * Z * -1;
      for (let x = 0; x < W2; x++) {
        const o = (y * W2 + x) * 3; let R = 0, G = 0, B = 0;
        for (const [q, w] of bands) { const sx = Math.round(x - shift - q * disp); if (sx < 0 || sx >= W2) continue; const i = (y * W2 + sx) * 3; R += lit[i] * w[0]; G += lit[i + 1] * w[1]; B += lit[i + 2] * w[2]; }
        const v = [R / sum[0], G / sum[1], B / sum[2]], lum = v[0] * 0.3 + v[1] * 0.55 + v[2] * 0.15;
        const amp = 1.2 + 15 * Math.sqrt(clamp(lum * 1.6 + Math.max(...v) * 0.35, 0, 1)), n = (hash(x, y, 3) + hash(x >> 1, y >> 1, 5) - 1) * amp;
        for (let k = 0; k < 3; k++) px[o + k] = clamp(Math.pow(Math.pow(ground[k] / 255, 2.2) + v[k], 1 / 2.2) * 255 + n, 0, 255);
      }
    }
    flush(g, px);
  }

  // ---- RISO: two plates on cotton paper ------------------------------------------------------------------------
  function riso(g, D, pl) {
    const MX = -3, MY = 3, paper = [246, 243, 235], blue = [30, 66, 112], red = [198, 44, 36], slate = new Float32Array(W2 * H2), brick = new Float32Array(W2 * H2);
    for (const f of D.faces) {
      const isRed = f.ink === "red", cov = isRed ? coverage(f, MX, MY, 3) : visible(f, D, 5), [x0, y0, x1, y1] = bounds(cov), out = isRed ? brick : slate;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W2 + x; if (!cov[i]) continue;
        const [t0, r0] = f.at((x + 0.5) / Z - (isRed ? MX : 0), (y + 0.5) / Z - (isRed ? MY : 0)), t = clamp(t0, 0, 1);
        let k;
        if (f.id === "wing") k = 1.12 - 1.02 * Math.pow(t, 1.1);
        else if (f.id === "inner") k = 0.12 + 1.0 * t;
        else if (f.id === "keel") k = 1.15 - 1.02 * Math.pow(t, 1.15);
        else if (f.ring) k = 1.15 - 1.05 * t;
        else if (f.blade) k = 0.15 + 1.0 * t;
        else if (f.id === "edge") k = 1.1;
        else k = 1.12 - 0.42 * smooth(0.35, 1, t);
        k *= 1 + 0.03 * pl(t);
        const th = hash(x, y, 11) * 0.45 + hash(x >> 1, y >> 1, 13) * 0.55;       // cotton grain
        const spread = smooth(0, 1, th);                                              // even it out
        const solid = clamp((k - spread) * 6 + 0.5, 0, 1);
        out[i] = Math.max(out[i], solid * cov[i]);
      }
    }
    const px = field(paper), both = [62, 20, 40];
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const i = y * W2 + x, w = (hash(x >> 1, y >> 1, 7) - 0.5) * 2.4;
      const tooth = hash(x, y, 17) > 0.975 ? 0.55 : 1, mott = 0.95 + 0.05 * hash(x >> 1, y >> 1, 23);
      const a = slate[i] * mott * tooth, b = brick[i] * mott * tooth; // four possible surfaces: paper, either ink, both inks
      for (let k = 0; k < 3; k++) px[i * 3 + k] = clamp((paper[k] + w) * (1 - a) * (1 - b) + blue[k] * a * (1 - b) + red[k] * b * (1 - a) + both[k] * a * b, 0, 255);
    }
    flush(g, px);
  }

  // ---- CONTOUR: each face one hill --------------------------------------------------------------------------------
  function contour(g, D, pl, cfg) {
    const ground = rgb("#07090D"), px = field(ground);
    for (const f of D.faces) {
      const cov = visible(f, D), [x0, y0, x1, y1] = bounds(cov), h = hill(f, x0, y0, x1, y1), hot = f.ink === "red";
      const lo = rgb(hot ? "#FF2A40" : f.ink === "violet" ? "#5C86C4" : "#4E92CC"), hi = rgb(hot ? "#FFB4AA" : "#E8F6FF"), n = f.lines || cfg.lines[f.id], w2 = x1 - x0 + 1;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const i = y * W2 + x; if (!cov[i]) continue;
        const j = (y - y0) * w2 + x - x0, v = h[j] * (n + 0.6), xa = x > x0 ? h[j - 1] : h[j], xb = x < x1 ? h[j + 1] : h[j], ya = y > y0 ? h[j - w2] : h[j], yb = y < y1 ? h[j + w2] : h[j];
        const grad = (Math.hypot(xb - xa, yb - ya) / 2) * n + 1e-6, k = Math.max(1, Math.round(v)), u = clamp(k / n, 0, 1);
        const w = (hot ? 2 : 1.45) + (hot ? 1.3 : 1.35) * Math.pow(u, 1.4), dpx = Math.abs(v - k) / grad / Z;
        const fade = smooth(1.6, 3.4, 1 / grad / Z);
        const a = v < 0.5 ? 0 : clamp((w / 2 - dpx) * Z + 0.5, 0, 1) * lerp(0.55, 1, fade) * (hot ? 1 : 0.78 + 0.22 * u);
        const c = [0, 1, 2].map((q) => lerp(lo[q], hi[q], Math.pow(u, hot ? 2 : 1.1)));
        for (let q = 0; q < 3; q++) px[i * 3 + q] = lerp(px[i * 3 + q], c[q], a * cov[i]);
      }
    }
    flush(g, px);
    g.save(); g.setTransform(Z, 0, 0, Z, 0, 0); g.lineJoin = "round";
    const all = new Path2D();
    for (const f of D.faces) {
      const p = pathOf(f), hot = f.ink === "red"; all.addPath(p); g.save();
      for (const id of f.under || []) { const q = new Path2D(); q.rect(0, 0, W, H); q.addPath(pathOf(D.faces.find((x) => x.id === id))); g.clip(q, "evenodd"); }
      g.lineWidth = hot ? 3.8 : 2.8; g.strokeStyle = hot ? "#FF3044" : "#C6E4FC"; g.stroke(p); g.restore();
    }
    // the glow stays inside the outline, so the ground is clean
    const copy = new OffscreenCanvas(W2, H2); copy.getContext("2d").drawImage(g.canvas, 0, 0);
    g.clip(all, D.faces.some((f) => f.under) ? "nonzero" : "evenodd"); g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = "lighter"; g.globalAlpha = 0.3; g.filter = "blur(9px)"; g.drawImage(copy, 0, 0); g.restore();
  }
  // Height 0 at the outline, 1 at the crest. Triangles use weighted barycentric products, which put the crest near the
  // lit edge; other shapes use a soft distance to their own outline.
  function hill(f, x0, y0, x1, y1) {
    const w = x1 - x0 + 1, hh = y1 - y0 + 1, out = new Float32Array(w * hh);
    if (f.tri) {
      // squash < 1 pulls that edge's lines together, so the crest leans to the lit edge
      const [T, a, b] = f.tri, soft = { fold: 0.24, inner: 0.22 }[f.id] || 0.16, edges = [[T, a, f.lean || 0.62], [T, b, 1], [a, b, 1]].map(([p, q, k]) => { const l = Math.hypot(q[0] - p[0], q[1] - p[1]); return [(q[1] - p[1]) / l, (p[0] - q[0]) / l, p, k]; });
      const c = [(T[0] + a[0] + b[0]) / 3, (T[1] + a[1] + b[1]) / 3], side = edges.map(([nx, ny, p]) => Math.sign((c[0] - p[0]) * nx + (c[1] - p[1]) * ny));
      const d = (X, Y) => edges.map(([nx, ny, p, k], i) => (side[i] * ((X - p[0]) * nx + (Y - p[1]) * ny)) / k);
      let top = 0; for (let y = 0; y < hh; y += 4) for (let x = 0; x < w; x += 4) top = Math.max(top, Math.min(...d((x + x0) / Z, (y + y0) / Z)));
      const e = top * soft; let max = 0;
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const v = -e * Math.log(d((x + x0 + 0.5) / Z, (y + y0 + 0.5) / Z).reduce((n, q) => n + Math.exp(-q / e), 0)); out[y * w + x] = v; if (v > max) max = v; }
      for (let i = 0; i < out.length; i++) out[i] = Math.max(0, out[i] / max);
      return out;
    }
    const el = document.createElementNS("http://www.w3.org/2000/svg", "path"); el.setAttribute("d", f.d);
    const M = new DOMMatrix(f.matrix), len = el.getTotalLength(), S = Math.hypot(f.matrix[0], f.matrix[1]), step = 2.5, pts = [];
    for (let s = 0; s < len; s += step) { const q0 = el.getPointAtLength(s), p = M.transformPoint({ x: q0.x, y: q0.y }); pts.push([p.x, p.y]); }
    const eps = f.soft || 9, q = 2, gw = Math.ceil(w / Z / q) + 2, gh = Math.ceil(hh / Z / q) + 2, grid = new Float32Array(gw * gh);
    const flat = eps * Math.log((Math.sqrt(2 * Math.PI * eps * 12) + 0) / (step * S));
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) { const X = x0 / Z + x * q, Y = y0 / Z + y * q; let s = 0; for (const p of pts) s += Math.exp(-Math.hypot(p[0] - X, p[1] - Y) / eps); grid[y * gw + x] = -eps * Math.log(s) + flat; }
    let max = 0; const cov = coverage(f);
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
      const gx = x / Z / q, gy = y / Z / q, ix = gx | 0, iy = gy | 0, a = gx - ix, b = gy - iy, o = iy * gw + ix;
      const v = lerp(lerp(grid[o], grid[o + 1], a), lerp(grid[o + gw], grid[o + gw + 1], a), b); out[y * w + x] = Math.max(0, v); if (cov[(y + y0) * W2 + x + x0] > 0 && v > max) max = v;
    }
    for (let i = 0; i < out.length; i++) out[i] /= max;
    return out;
  }

  const TYPE = { obsidian: ["#FFFFFF", "#8C9BB4"], contour: ["#FFFFFF", "#8C9BB4"], optics: ["#FFFFFF", "#8C9BB4"], alabaster: ["#101A24", "#4E6072"], riso: ["#141C28", "#50606E"] };
  // what the grit dial (grit.js) shares with the clean prints
  window.LUM = { W, H, Z, W2, H2, clamp, lerp, smooth, hash, rgb, coverage, visible, bounds, night, day, NIGHT, words, field, flush };
  window.draw = async function (cfg) {
    await Promise.all(['600 62px "Inter Display"', '400 13px "Commit Mono"'].map((f) => document.fonts.load(f)));
    const c = document.querySelector("canvas"); c.width = W2; c.height = H2; const g = c.getContext("2d"), D = window.DRAWINGS[cfg.subject];
    (cfg.grit > 0 ? window.GRIT : { obsidian, alabaster, optics, riso, contour })[cfg.style](g, D, pleats(cfg.areas), cfg);
    return words(g, cfg, ...TYPE[cfg.style]);
  };
})();
