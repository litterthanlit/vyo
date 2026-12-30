// OBSIDIAN: the object is made of words. Every mark is a whole file name from the project; there are no dots, lines or fills.
// Each face has flat coordinates [u, v]: u runs the way its words read, v runs from the top of a letter to its foot.
// On the glider u and v are the logarithm of the distance to the nose and the angle around it, so rows of type close in on
// the nose and letters shrink with them without being bent out of shape. Words are packed flat, then laid onto the face.
(function () {
  "use strict";
  const { W2, H2, Z, clamp, lerp, hash, rgb, visible, bounds, NIGHT, words } = window.LUM;
  const GROUND = rgb("#07080B");

  // ---- faces laid flat: to(x, y) -> [u, v], from(u, v) -> [x, y], size(u, v) = pixels per flat unit -----------------
  function flat(f) {
    if (f.tri) {
      const [T, a, b] = f.tri, ang = (p) => Math.atan2(p[1] - T[1], p[0] - T[0]), top = ang(a), far = Math.max(...[a, b].map((p) => Math.hypot(p[0] - T[0], p[1] - T[1])));
      return { near: far, size: (u) => far * Math.exp(-u),
        to(x, y) { return [Math.log(far / (Math.hypot(x - T[0], y - T[1]) + 1e-6)), top - Math.atan2(y - T[1], x - T[0])]; },
        from(u, v) { const d = far * Math.exp(-u), q = top - v; return [T[0] + d * Math.cos(q), T[1] + d * Math.sin(q)]; } };
    }
    const M = new DOMMatrix(f.matrix), I = M.inverse(), S = Math.hypot(f.matrix[0], f.matrix[1]);
    const loc = (x, y) => { const p = I.transformPoint({ x, y }); return [p.x, p.y]; }, out = (x, y) => { const p = M.transformPoint({ x, y }); return [p.x, p.y]; };
    if (f.ring) {
      // The hole sits off centre. A Mobius map makes both circles share a centre, so rows of type fit the band exactly and
      // swell where it is thick. The bow reads clockwise, starting behind the collar.
      const R = 222, C = [420, 228], p = (66 - 228) / R, q = (252 - 228) / R, h = (1 + p * q) / (p + q), a = h + Math.sqrt(h * h - 1); // along the axis, down is plus
      const turn = (x, y, s) => { const n = x + s * a, d = 1 + s * a * x, e = s * a * y, w = d * d + e * e; return [(n * d + y * e) / w, (y * d - n * e) / w]; }; // (z + sa) / (1 + saz)
      const from = (u, v) => { const [x, y] = turn(Math.exp(-v) * Math.cos(u), Math.exp(-v) * -Math.sin(u), 1); return out(C[0] - y * R, C[1] + x * R); };
      const size = (u, v) => { const [x0, y0] = from(u - 5e-4, v), [x1, y1] = from(u + 5e-4, v); return Math.hypot(x1 - x0, y1 - y0) * 1e3; };
      return { near: Math.max(size(0, 0), size(Math.PI, 0)), size, from,
        to(x, y) { const [X, Y] = loc(x, y), [i, j] = turn((Y - C[1]) / R, -(X - C[0]) / R, -1), u = Math.atan2(-j, i); return [u < 0 ? u + 2 * Math.PI : u, -Math.log(Math.hypot(i, j) + 1e-6)]; } };
    }
    if (f.id === "collar") return { near: S * 240, size: () => S * 240, to: (x, y) => { const [p, q] = loc(x, y); return [(540 - p) / 240, (q - 384) / 240]; }, from: (u, v) => out(540 - u * 240, 384 + v * 240) };
    const x0 = f.id === "edge" ? 424 : 222;
    return { near: S * 240, size: () => S * 240, to: (x, y) => { const [p, q] = loc(x, y); return [(q - 474) / 240, (p - x0) / 240]; }, from: (u, v) => out(x0 + v * 240, 474 + u * 240) };
  }

  // ---- light: a hard lit edge falling into the dark, with a floor so that the outline never goes out ----------------
  function light(f, x, y) {
    if (f.ring) return 0.36 + 0.64 * Math.pow(0.5 + 0.5 * Math.cos(Math.atan2(y - 318, x - 306) + 0.15), 1.7); // lit from the right
    const t = clamp(f.at(x, y)[0], 0, 1);
    if (f.ink === "red") return 0.5 + 0.18 * Math.exp(-Math.pow((t - 0.36) / 0.2, 2)) - 0.06 * t;
    if (f.blade) return 0.42 + 0.58 * Math.exp(-Math.pow(t / 0.26, 1.4));
    if (f.id === "inner") return 0.37 + 0.3 * Math.exp(-t / 0.16);
    if (f.id === "keel") return 0.54 + 0.46 * Math.exp(-Math.pow(t / 0.36, 1.7));
    if (f.id === "edge") return 0.56;
    return 0.6 + 0.4 * Math.exp(-Math.pow(t / 0.46, 1.8));
  }

  // Heights of the rows of type, top to bottom. The tall ones stand where the light falls.
  const ROWS = {
    wing: [44, 36, 30, 25, 21, 18, 16, 14, 13, 12, 11, 11, 10], inner: [22, 18, 15, 13, 12, 11, 10], fold: [22, 58, 28, 18], keel: [54, 42, 34, 28, 24, 21, 18, 16, 14, 13, 12, 12, 11, 11],
    bow: [40, 32, 26, 20, 15, 11], blade: [8, 9, 10, 11, 12, 14, 16, 18, 22, 28, 38], edge: [16, 24, 32], collar: [32, 46, 32],
  };

  // How many small words come loose from each trailing edge. The red part stays whole.
  const LOOSE = { wing: 7, inner: 4, keel: 8, blade: 5, edge: 3 };

  // ---- type ----------------------------------------------------------------------------------------------------------
  const pen = new OffscreenCanvas(8, 8).getContext("2d");
  const cut = (g) => { g.font = `900 100px "Inter Display"`; g.letterSpacing = "-2.5px"; g.textBaseline = "alphabetic"; };
  const inks = new Map();
  function ink(s) { // the box the letters really fill, at 100px
    if (!inks.has(s)) { cut(pen); const m = pen.measureText(s); inks.set(s, { l: -m.actualBoundingBoxLeft, up: m.actualBoundingBoxAscent, h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight }); }
    return inks.get(s);
  }

  // ---- packing: whole rows first, then smaller names in the corners that the rows left open ---------------------------
  function pack(f, cov, m, names, cfg, seed) {
    let n = 0; const rnd = () => hash(n++, seed, 77);
    const [bx, by, cx, cy] = bounds(cov).map((q) => q / Z); let lo = [1e9, 1e9], hi = [-1e9, -1e9];
    for (let y = by; y <= cy; y += 2) for (let x = bx; x <= cx; x += 2) { if (!cov[Math.floor(y * Z) * W2 + Math.floor(x * Z)]) continue; m.to(x, y).forEach((q, k) => { lo[k] = Math.min(lo[k], q); hi[k] = Math.max(hi[k], q); }); }
    if (f.tri) { lo = [0, 0]; hi = [Math.min(hi[0], Math.log(m.near / 16)), hi[1]]; } else if (f.ring) lo[1] = 0;
    const rows = Math.round(((hi[1] - lo[1]) * m.near) / cfg.unit), e = (hi[1] - lo[1]) / rows, cols = Math.floor((hi[0] - lo[0]) / e * 2), du = e / 2;
    const open = new Uint8Array(rows * cols), seen = (u, v) => { const [x, y] = m.from(u, v), i = Math.floor(y * Z), j = Math.floor(x * Z); for (let b = -2; b <= 2; b += 2) for (let a = -2; a <= 2; a += 2) if (i + b >= 0 && j + a >= 0 && i + b < H2 && j + a < W2 && cov[(i + b) * W2 + j + a] > 0.5) return true; return false; };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { let ok = 1; for (const a of [0.1, 0.9]) for (const b of [0.12, 0.88]) if (!seen(lo[0] + (i + a) * du, lo[1] + (j + b) * e)) ok = 0; open[j * cols + i] = ok; }
    const free = (i, j, w, k) => { if (i < 0 || j < 0 || i + w > cols || j + k > rows) return false; for (let q = j; q < j + k; q++) for (let p = i; p < i + w; p++) if (!open[q * cols + p]) return false; return true; };
    const px = (i, j) => e * m.size(lo[0] + i * du, lo[1] + j * e), wide = (s, k) => (ink(s).w / ink(s).h) * k * 2 + 0.5 * k, out = [];
    const put = (file, i, j, w, k) => { for (let q = j; q < j + k; q++) open.fill(0, q * cols + i, q * cols + i + w); file.uses++; out.push({ s: file.s, loc: file.loc, u: lo[0] + i * du, v: lo[1] + j * e, w: w * du, h: k * e }); };
    // rows, tail to nose, tallest in the light; the biggest files go first, so they take the tallest rows
    const plan = ROWS[f.id], sum = plan.reduce((p, q) => p + q, 0); let at = 0, next = 0;
    const tracks = plan.map((h) => { const a = Math.round((at / sum) * rows); at += h; return [a, Math.round((at / sum) * rows) - a]; });
    for (const [j, k] of [...tracks].sort((a, b) => b[1] - a[1])) for (let i = 0; i < cols; i++) {
      if (!free(i, j, 1, k)) continue;
      let run = 1; while (free(i + run, j, 1, k)) run++;
      while (run > 0 && px(i, j) * k > cfg.least) {
        // the next file by size, or one of the few after it when that one is too long
        let best = null;
        for (let q = 0; q < Math.min(names.length, 14); q++) { const file = names[(next + q) % names.length], w = wide(file.s, k); if (w * 0.86 > run) continue; const rest = run - w, bad = q * 0.12 + file.uses + (rest > 0 && rest < 5 * k ? 1 : 0) + (Math.abs(rest) < w * 0.14 ? -0.6 : 0); if (!best || bad < best[0]) best = [bad, file, Math.abs(rest) < w * 0.16 ? run : Math.round(w)]; }
        if (!best) break;
        const [, file, w] = best; if (file === names[next % names.length]) next++; while (names[next % names.length].uses > names[(next + 1) % names.length].uses) next++;
        put(file, i, j, w, k); i += w; run -= w;
      }
      i += run;
    }
    for (const mul of f.ring ? [6, 4, 3, 2] : f.tri ? [2.4, 1.8, 1.3] : [3, 2.4, 1.8, 1.4]) for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      if (!open[j * cols + i]) continue;
      const real = px(i, j), k = Math.max(1, Math.round((mul * cfg.least) / real));
      if (real * k < cfg.least * mul * 0.7 || !free(i, j, 1, k)) continue;
      let run = 1; while (run < cols && free(i + run, j, 1, k)) run++;
      // the least used names of about the right size; a word may be set a little wider or tighter to close the row
      let pick = null;
      for (const file of names) {
        const w = wide(file.s, k); let use = Math.round(w), bad = Math.abs(Math.log(file.size / (k * real))) * 0.4 + file.uses * 0.5 + rnd() * 0.5;
        if (w * 0.8 > run || file.uses > 1) continue;
        const rest = run - w; if (rest < w * 0.25 && rest > -w * 0.2) use = run; else if (rest < 9 * k) bad += 1.5;
        if (!pick || bad < pick[0]) pick = [bad, file, use];
      }
      if (pick) { put(pick[1], i, j, Math.min(run, pick[2]), k); i += pick[2] - 1; }
    }
    return out;
  }

  // ---- a few of the smallest files, kept out of the rows, come loose off the trailing edge ------------------------------------------
  function shed(f, m, set, left, busy, cfg, seed) {
    const way = f.tri ? -1 : 1, count = left.length, loose = [], v0 = Math.min(...set.map((q) => q.v)), v1 = Math.max(...set.map((q) => q.v + q.h));
    const on = (u, v) => busy(...m.from(u, v)), us = set.flatMap((q) => [q.u, q.u + q.w]), start = way < 0 ? Math.min(...us) : Math.max(...us);
    for (let n = 0; n < 400 && loose.length < count; n++) {
      const rnd = (k) => hash(n, seed, k), v = lerp(v0, v1, rnd(41)); let u = start + way * 0.02; while (!on(u, v) && Math.abs(u - start) < 1) u -= way * 0.004;
      if (Math.abs(u - start) >= 1) continue;
      const s = m.size(u, v), far = rnd(43) ** 1.7, h = lerp(12.5, 6, far) * lerp(0.8, 1.1, rnd(45)), file = left[Math.floor(rnd(47) * left.length)], w = (ink(file.s).w / ink(file.s).h) * h, off = 8 + 130 * far + w / 2;
      const [x, y] = m.from(u + (way * off) / s, v), [x0, y0] = m.from(u + 0.01, v), [x1, y1] = m.from(u + 0.02, v), a = Math.atan2(y1 - y0, x1 - x0) + (rnd(49) - 0.5) * 1.5 * far, cx = Math.cos(a), cy = Math.sin(a);
      const box = []; for (let k = -0.55; k < 0.6; k += 0.05) for (const o of [-0.8, 0, 0.8]) box.push([x + cx * w * k - cy * h * o, y + cy * w * k + cx * h * o]);
      if (box.some(([p, o]) => p < 14 || p > 826 || o > 1165 || busy(p, o) || (p < cfg.keep[0] && o > cfg.keep[1]))) continue;
      left.splice(left.indexOf(file), 1); loose.push({ s: file.s, x, y, a, w, h, L: light(f, ...m.from(u - (way * 6) / s, v)), ink: f.ink });
      const old = busy; busy = (p, o) => old(p, o) || box.some(([i, j]) => Math.hypot(i - p, j - o) < h * 0.8); // never on top of each other
    }
    return loose;
  }

  // ---- one face: its words set flat in their colours, then carried onto the sheet --------------------------------------
  function lay(px, f, cov, m, set) {
    const S = m.near * Z * 1.25, u0 = Math.min(...set.map((q) => q.u)), v0 = Math.min(...set.map((q) => q.v)) - 0.004, u1 = Math.max(...set.map((q) => q.u + q.w)), v1 = Math.max(...set.map((q) => q.v + q.h)) + 0.004;
    let c = new OffscreenCanvas(Math.ceil((u1 - u0) * S), Math.ceil((v1 - v0) * S)); const g = c.getContext("2d");
    set.forEach((q, n) => {
      const real = q.h * m.size(q.u + q.w / 2, q.v + q.h / 2);
      const flare = hash(n, q.loc, 5) > 0.97, own = 0.9 + 0.24 * hash(n, q.loc, 9);
      const shade = (L) => (L > 0.9 ? L : clamp(L * own, 0.2, 1)), col = (at) => { const [x, y] = m.from(q.u + q.w * at, q.v + q.h / 2); return `rgb(${NIGHT[f.ink](flare ? 0.95 : shade(light(f, x, y))).map(Math.round)})`; }, b = ink(q.s), gap = Math.min(0.12 * q.h * S, (0.9 / real) * q.h * S * Z * 0.7), H = q.h * S - gap, W = q.w * S - q.h * S * 0.2;
      g.save(); g.translate((q.u - u0) * S, (q.v - v0) * S + gap / 2); g.scale(W / b.w, H / b.h); cut(g); [...q.s].forEach((ch, i) => { const x = g.measureText(q.s.slice(0, i + 1)).width - g.measureText(ch).width; g.fillStyle = col(clamp(x / b.w, 0, 1)); g.fillText(ch, x - b.l, b.up); }); g.restore();
    });
    // smaller and smaller copies, so that the far end near the nose stays clean
    const mips = []; for (;;) { const d = c.getContext("2d").getImageData(0, 0, c.width, c.height); mips.push(d); if (c.height < 4 || mips.length > 6) break; const h = new OffscreenCanvas(Math.ceil(c.width / 2), Math.ceil(c.height / 2)), q = h.getContext("2d"); q.imageSmoothingQuality = "high"; q.drawImage(c, 0, 0, c.width / 2, c.height / 2); c = h; }
    const [x0, y0, x1, y1] = bounds(cov), N = 3;
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (!cov[y * W2 + x]) continue; let A = 0, R = 0, G = 0, B = 0;
      for (let q = 0; q < N * N; q++) {
        const [u, v] = m.to((x + ((q % N) + 0.5) / N) / Z, (y + (Math.floor(q / N) + 0.5) / N) / Z), l = clamp(Math.floor(Math.log2(S / (m.size(u, v) * Z)) - 0.6), 0, mips.length - 1), d = mips[l], k = S / 2 ** l;
        const X = (u - u0) * k - 0.5, Y = (v - v0) * k - 0.5, i = Math.floor(X), j = Math.floor(Y), a = X - i, b = Y - j;
        for (const [p, s, w] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { if (p < 0 || s < 0 || p >= d.width || s >= d.height) continue; const o = (s * d.width + p) * 4, e = (d.data[o + 3] / 255) * w; A += e; R += d.data[o] * e; G += d.data[o + 1] * e; B += d.data[o + 2] * e; }
      }
      const n = N * N, o = (y * W2 + x) * 4; [R, G, B].forEach((q, k) => (px.data[o + k] = px.data[o + k] * (1 - A / n) + q / n));
    }
  }

  window.drawObsidian = async function (cfg) {
    await Promise.all(['900 62px "Inter Display"', '600 62px "Inter Display"', '400 13px "Commit Mono"'].map((f) => document.fonts.load(f)));
    const c = document.querySelector("canvas"); c.width = W2; c.height = H2; const g = c.getContext("2d"), D = window.DRAWINGS[cfg.subject];
    g.fillStyle = `rgb(${GROUND.join()})`; g.fillRect(0, 0, W2, H2); const px = g.getImageData(0, 0, W2, H2);
    const faces = D.faces.map((f) => ({ f, cov: visible(f, D) })), area = (q) => q.cov.reduce((s, v) => s + v, 0);
    // the red part takes the accent folder; the other files are dealt to the other faces, biggest first, by room
    const cool = faces.filter((q) => q.f.ink !== "red").map((q) => ({ ...q, room: area(q), took: 0, names: [] }));
    for (const file of cfg.names) { const q = cool.reduce((a, b) => (b.took / b.room < a.took / a.room ? b : a)); q.names.push({ ...file, uses: 0 }); q.took += file.size ** 2 * file.s.length; }
    const count = {}, loose = [], every = new Uint8Array(W2 * H2); for (const { cov } of faces) for (let i = 0; i < every.length; i++) if (cov[i]) every[i] = 1;
    const busy = (x, y) => every[Math.floor(y * Z) * W2 + Math.floor(x * Z)] > 0;
    faces.forEach(({ f, cov }, i) => {
      const names = f.ink === "red" ? cfg.accent.map((q) => ({ ...q, uses: 0 })) : cool.find((q) => q.f === f).names, short = names.filter((q) => q.s.length > 5 && q.s.length < 17).slice(-(LOOSE[f.id] || 0)), left = LOOSE[f.id] ? short : [], m = flat(f), set = pack(f, cov, m, names.filter((q) => !left.includes(q)), cfg, i + 1);
      loose.push(...shed(f, m, set, left, busy, cfg, i + 1)); count[f.id] = set.length; lay(px, f, cov, m, set);
    });
    g.putImageData(px, 0, 0); count.loose = loose.length;
    for (const q of loose) { const b = ink(q.s); g.save(); g.setTransform(Z, 0, 0, Z, q.x * Z, q.y * Z); g.rotate(q.a); g.scale(q.w / b.w, q.h / b.h); cut(g); g.fillStyle = `rgb(${NIGHT[q.ink](Math.max(q.L, 0.5)).map(Math.round)})`; g.fillText(q.s, -b.l - b.w / 2, b.up - b.h / 2); g.restore(); }
    g.letterSpacing = "0px";
    return { count, right: words(g, cfg, "#FFFFFF", "#8C9BB4") };
  };
})();
