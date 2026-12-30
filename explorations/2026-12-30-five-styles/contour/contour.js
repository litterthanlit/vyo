// The object is a map. Every face is a piece of land: its files push it up, rain wears it down, and only then is it surveyed.
(function () {
  "use strict";
  const { W, H, Z, clamp, lerp, smooth, hash, rgb, words } = window.LUM;
  const Q = 2.5, GW = Math.ceil(W / Q) + 1, GH = Math.ceil(H / Q) + 1, N = GW * GH;
  const GROUND = "#07090D", SUN = [0.62, 0.78];
  // scarp: the edges that fall as cliffs, so no water leaves there. levels: contour intervals from shore to summit.
  const LAND = {
    wing: { levels: 20, dip: 0.42, scarp: [0] }, inner: { levels: 15, dip: 0.42, scarp: [0] }, fold: { levels: 12, dip: 0.35 }, keel: { levels: 21, dip: 0.57, scarp: [0] },
    bow: { levels: 18, dip: 0.4 }, blade: { levels: 13, dip: 0.35 }, edge: { levels: 9, dip: 0.35 }, collar: { levels: 10, dip: 0.35 },
  };
  const INK = { ice: ["#2A5A92", "#78B6EE", "#F2FAFF"], deep: ["#2A5A92", "#78B6EE", "#F2FAFF"], violet: ["#2A5A92", "#78B6EE", "#F2FAFF"], red: ["#A3122A", "#FF2E44", "#FF5C56"] };

  function pathOf(f) { const p = new Path2D(); p.addPath(new Path2D(f.d), f.matrix ? new DOMMatrix(f.matrix) : undefined); return p; }
  /** The outline as closed rings of points on the sheet. */
  function rings(f) {
    if (f.tri) return [f.tri];
    const M = new DOMMatrix(f.matrix);
    return f.d.split(/(?=M)/).map((d) => {
      const el = document.createElementNS("http://www.w3.org/2000/svg", "path"); el.setAttribute("d", d);
      const n = /a/i.test(d) ? 160 : 0, at = (q) => { const p = M.transformPoint(q); return [p.x, p.y]; };
      if (n) return Array.from({ length: n }, (_, i) => at(el.getPointAtLength((i / n) * el.getTotalLength())));
      let x = 0, y = 0; const out = [];
      for (const [, c, a] of d.matchAll(/([MLHV])([^MLHVZ]*)/g)) { const v = a.trim().split(/[ ,]+/).map(Number); if (c === "H") x = v[0]; else if (c === "V") y = v[0]; else [x, y] = v; out.push(at({ x, y })); }
      return out;
    });
  }
  const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], u = clamp(((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy), 0, 1); return Math.hypot(x - a[0] - u * dx, y - a[1] - u * dy); };

  /** Signed distance to the shore (positive on land) and to the nearest cliff. */
  function survey(f, D) {
    const ctx = document.createElement("canvas").getContext("2d"), p = pathOf(f), over = (f.under || []).map((id) => D.faces.find((x) => x.id === id));
    const segs = [f, ...over].flatMap((g, k) => rings(g).flatMap((r) => r.map((a, i) => [a, r[(i + 1) % r.length], k === 0 && (LAND[f.id].scarp || []).includes(i)])));
    const shore = new Float32Array(N), cliff = new Float32Array(N).fill(1e3), beach = new Float32Array(N).fill(1e3);
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const x = i * Q, y = j * Q, o = j * GW + i; let d = 1e3;
      for (const [a, b, s] of segs) { const e = segDist(x, y, a, b); if (e < d) d = e; if (s) { if (e < cliff[o]) cliff[o] = e; } else if (e < beach[o]) beach[o] = e; }
      shore[o] = ctx.isPointInPath(p, x, y, "evenodd") && !over.some((g) => ctx.isPointInPath(pathOf(g), x, y, "evenodd")) ? d : -d;
    }
    return { shore, cliff, beach };
  }

  /** Files settle on the face in path order from the nose outwards, so a folder is one stretch of country. */
  function settle(f, S, files) {
    const cells = []; for (let o = 0; o < N; o++) if (S.shore[o] > 7) { const x = (o % GW) * Q, y = Math.floor(o / GW) * Q, [t, r] = f.at(x, y); cells.push([f.ring ? t : r, f.ring ? r : t, x, y]); }
    cells.sort((a, b) => a[0] - b[0]);
    return files.map(([name, loc], i) => {
      const band = cells.slice(Math.floor((i / files.length) * cells.length), Math.floor(((i + 1) / files.length) * cells.length) + 1).sort((a, b) => a[1] - b[1]);
      const c = band[Math.floor((((i + 1) * 0.6180339) % 1) * band.length)] || cells[0]; return { name, loc, x: c[2], y: c[3] };
    });
  }

  /** Uplift against running water until the two balance. This is what makes the ridges crisp and the valleys branch. */
  function erode(S, towns, id) {
    const on = new Uint8Array(N), out = new Uint8Array(N), U = new Float32Array(N), h = new Float32Array(N), cells = [];
    const big = Math.max(...towns.map((t) => t.loc));
    for (const t of towns) {
      const q = Math.sqrt(t.loc / big), R = 10 + 34 * q, n = Math.ceil((R * 2.4) / Q), ci = Math.round(t.x / Q), cj = Math.round(t.y / Q);
      for (let j = Math.max(0, cj - n); j <= Math.min(GH - 1, cj + n); j++) for (let i = Math.max(0, ci - n); i <= Math.min(GW - 1, ci + n); i++) U[j * GW + i] += 2.4 * q * Math.exp(-((i * Q - t.x) ** 2 + (j * Q - t.y) ** 2) / (R * R));
    }
    for (let o = 0; o < N; o++) if (S.shore[o] > 0) { on[o] = 1; cells.push(o); U[o] = 0.35 + U[o] + 0.25 * hash(o % GW, (o / GW) | 0, 7); }
    for (const o of cells) out[o] = [1, -1, GW, -GW].some((k) => !on[o + k]) && S.beach[o] < S.cliff[o] + 1 ? 1 : 0;
    const NB = [1, -1, GW, -GW, GW + 1, GW - 1, -GW + 1, -GW - 1], LEN = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2], rec = new Int32Array(N), len = new Float32Array(N), area = new Float32Array(N), order = new Int32Array(cells.length), done = new Uint8Array(N);
    for (const o of cells) h[o] = S.beach[o] * 0.02;
    const heap = [], less = (a, b) => h[a] < h[b] || (h[a] === h[b] && a < b);
    const push = (o) => { let i = heap.push(o) - 1; while (i) { const p = (i - 1) >> 1; if (!less(o, heap[p])) break; heap[i] = heap[p]; i = p; } heap[i] = o; };
    const pop = () => { const top = heap[0], o = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && less(heap[c + 1], heap[c])) c++; if (!less(heap[c], o)) break; heap[i] = heap[c]; i = c; } heap[i] = o; } return top; };
    const K = 0.35, dt = 1.2, M = 0.45, DIFF = 0.1;
    for (let step = 0; step < 70; step++) {
      // drain from the shore inwards; pits fill to their lowest pass
      done.fill(0); let n = 0;
      for (const o of cells) { if (out[o]) { h[o] = 0; rec[o] = o; done[o] = 1; push(o); } }
      while (heap.length) { const o = pop(); order[n++] = o; for (const k of NB) { const q = o + k; if (on[q] && !done[q]) { done[q] = 1; if (h[q] <= h[o]) h[q] = h[o] + 1e-5; push(q); } } }
      for (let i = 0; i < n; i++) { const o = order[i]; area[o] = 1; if (out[o]) continue; let best = 0; for (let k = 0; k < 8; k++) { const q = o + NB[k]; if (!on[q]) continue; const s = ((h[o] - h[q]) / LEN[k]) * (0.75 + 0.5 * hash(o, k, 11)); if (s > best) { best = s; rec[o] = q; len[o] = LEN[k]; } } }
      for (let i = n - 1; i >= 0; i--) if (rec[order[i]] !== order[i]) area[rec[order[i]]] += area[order[i]];
      for (let i = 0; i < n; i++) { const o = order[i]; if (out[o]) continue; const c = (K * dt * Math.pow(area[o], M)) / len[o]; h[o] = (h[o] + dt * U[o] + c * h[rec[o]]) / (1 + c); }
      for (let r = 0; r < 4; r++) { const g = h.slice(); for (const o of cells) if (!out[o]) { let s = 0, c = 0; for (let k = 0; k < 4; k++) if (on[o + NB[k]]) { s += g[o + NB[k]]; c++; } h[o] = g[o] + DIFF * (s - c * g[o]); } }
    }
    for (let r = 0; r < 2; r++) { const g = h.slice(); for (const o of cells) { let s = g[o] * 2, c = 2; for (const k of NB) if (on[o + k]) { s += g[o + k]; c++; } h[o] = s / c; } }
    const top = [...cells.map((o) => h[o])].sort((a, b) => a - b)[Math.floor(cells.length * 0.985)], L = LAND[id], F = new Float32Array(N), deep = Math.max(...cells.map((o) => S.shore[o]));
    // the fold itself: a cliff on one side and a long even slope on the other, or a plain roof where there is no cliff
    const dip = (o) => (S.cliff[o] < 999 ? S.beach[o] / (S.beach[o] + S.cliff[o]) * Math.min(1, (S.beach[o] + S.cliff[o]) / 130) : S.shore[o] / deep);
    for (let o = 0; o < N; o++) {
      const d = S.shore[o]; let v = d * 0.12;
      if (d > 0) v = 1.4 * smooth(-7, 7, d) - 0.7 + (L.levels - 0.7) * lerp(Math.pow(h[o] / top, 0.95), dip(o), L.dip) * smooth(0, 34, S.cliff[o]) * smooth(0, 5, d);
      F[o] = v;
    }
    return F;
  }

  /** Marching squares, joined into lines, corners eased without moving them. */
  function trace(F, level) {
    const next = new Map(), pts = new Map(), at = (a, b) => { const k = a < b ? a * 4 + (b - a === 1 ? 0 : 1) : b * 4 + (a - b === 1 ? 0 : 1); if (!pts.has(k)) { const u = (level - F[a]) / (F[b] - F[a]), xa = a % GW, ya = (a / GW) | 0, xb = b % GW, yb = (b / GW) | 0; pts.set(k, [lerp(xa, xb, u) * Q, lerp(ya, yb, u) * Q]); } return k; };
    const link = (a, b) => next.set(a, b); // high ground is always on the same side
    for (let j = 0; j < GH - 1; j++) for (let i = 0; i < GW - 1; i++) {
      const a = j * GW + i, b = a + 1, c = b + GW, d = a + GW, m = (F[a] > level) | ((F[b] > level) << 1) | ((F[c] > level) << 2) | ((F[d] > level) << 3);
      if (!m || m === 15) continue;
      const n = () => at(a, b), e = () => at(b, c), s = () => at(d, c), w = () => at(a, d);
      switch (m) {
        case 1: link(w(), n()); break; case 2: link(n(), e()); break; case 3: link(w(), e()); break; case 4: link(e(), s()); break;
        case 5: link(w(), n()); link(e(), s()); break; case 6: link(n(), s()); break; case 7: link(w(), s()); break; case 8: link(s(), w()); break;
        case 9: link(s(), n()); break; case 10: link(n(), e()); link(s(), w()); break; case 11: link(s(), e()); break; case 12: link(e(), w()); break;
        case 13: link(e(), n()); break; case 14: link(n(), w()); break;
      }
    }
    const lines = [];
    while (next.size) { const start = next.keys().next().value, l = []; let k = start; while (next.has(k)) { l.push(pts.get(k)); const q = next.get(k); next.delete(k); k = q; } if (k === start) lines.push(ease(l)); }
    return lines;
  }
  /** A small ring that rises or sinks less than half an interval is not a hill, and the surveyor leaves it out. */
  function mound(F, level, pts) {
    if (pts.length > 150) return false;
    const p = new Path2D(), xs = pts.map((a) => a[0]), ys = pts.map((a) => a[1]), ctx = document.createElement("canvas").getContext("2d"); pts.forEach((a) => p.lineTo(...a));
    for (let j = Math.floor(Math.min(...ys) / Q); j <= Math.max(...ys) / Q; j++) for (let i = Math.floor(Math.min(...xs) / Q); i <= Math.max(...xs) / Q; i++) if (Math.abs(F[j * GW + i] - level) > 0.5 && ctx.isPointInPath(p, i * Q, j * Q)) return false;
    return true;
  }
  function ease(l) {
    const n = l.length; let p = l;
    for (let r = 0; r < 2; r++) p = p.map((q, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n]; return [q[0] / 2 + (a[0] + b[0]) / 4, q[1] / 2 + (a[1] + b[1]) / 4]; });
    const out = []; let sx = 0; // even steps, so weights change smoothly
    for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n], d = Math.hypot(b[0] - a[0], b[1] - a[1]); while (sx < d) { const u = sx / d; out.push([lerp(a[0], b[0], u), lerp(a[1], b[1], u)]); sx += 1.5; } sx -= d; }
    return out;
  }

  // ---- names --------------------------------------------------------------------------------------------------------
  const FONT = '700 13.5px "Commit Mono"', TRACK = 0.7;
  /** Finds the calmest run of a contour near the place and sets the name along it. */
  function place(g, name, lines, S, F, towns, taken) {
    g.font = FONT; const wide = [...name.text].reduce((s, c) => s + g.measureText(c).width + TRACK, -TRACK), n = Math.ceil((wide + 14) / 1.5);
    let [ax, ay] = name.at || [0, 0]; if (name.files) { let w = 0; for (const i of name.files) { const q = Math.sqrt(towns[i].loc); ax += towns[i].x * q; ay += towns[i].y * q; w += q; } ax /= w; ay /= w; }
    const pull = name.files ? 1 : 0.6; let best = null, low = 1e9;
    for (const l of lines) for (let i = 0; l.pts.length > n && i < l.pts.length; i += 4) {
      const p = Array.from({ length: n + 1 }, (_, k) => l.pts[(i + k) % l.pts.length]), a = p[0], b = p[n], c = Math.hypot(b[0] - a[0], b[1] - a[1]); if (c < wide) continue;
      const m = p[n >> 1], far = Math.hypot(m[0] - ax, m[1] - ay); if (far * pull > low) continue;
      const spots = [0, 0.2, 0.4, 0.6, 0.8, 1].map((u) => { const q = p[Math.floor(u * n)]; return Math.round(q[1] / Q) * GW + Math.round(q[0] / Q); });
      if (Math.min(...spots.map((o) => Math.min(S.shore[o] - 14, S.cliff[o] - 40))) < 0) continue;
      const steep = spots.reduce((v, o) => v + Math.hypot(F[o + 1] - F[o - 1], F[o + GW] - F[o - GW]) / (2 * Q), 0) / 6;
      if (taken.some((t) => t.run.some((q, k) => k % 6 === 0 && p.some((r, o) => o % 6 === 0 && Math.hypot(q[0] - r[0], q[1] - r[1]) < 34)))) continue;
      const nx = (a[1] - b[1]) / c, ny = (b[0] - a[0]) / c, off = p.map((q) => (q[0] - a[0]) * nx + (q[1] - a[1]) * ny), bend = Math.max(...off) - Math.min(...off);
      let wob = 0; for (let k = 6; k < n - 5; k += 3) wob += Math.abs(off[k - 6] + off[k + 6] - 2 * off[k]);
      const cost = far * pull + bend * 3 + wob * 8 + steep * 160 - (l.level % 5 ? 0 : 6) + (Math.abs(b[1] - a[1]) / c) * 14;
      if (cost < low) { low = cost; best = p; name.off = Math.round(far); }
    }
    if (!best) return null;
    let run = best; // left to right, and bottom to top once a name stands nearly upright
    const rx = run[n][0] - run[0][0], ry = run[n][1] - run[0][1]; if (Math.abs(rx) < 0.36 * Math.abs(ry) ? ry > 0 : rx < 0) run = run.slice().reverse();
    for (let r = 0; r < 500; r++) run = run.map((q, k) => (k === 0 || k === n ? q : [(run[k - 1][0] + 2 * q[0] + run[k + 1][0]) / 4, (run[k - 1][1] + 2 * q[1] + run[k + 1][1]) / 4]));
    return { ...name, run, wide, cost: low };
  }
  function letter(g, t) {
    const L = [0]; for (let i = 1; i < t.run.length; i++) L.push(L[i - 1] + Math.hypot(t.run[i][0] - t.run[i - 1][0], t.run[i][1] - t.run[i - 1][1]));
    const at = (s) => { let i = 1; while (i < L.length - 1 && L[i] < s) i++; const u = (s - L[i - 1]) / (L[i] - L[i - 1]), a = t.run[i - 1], b = t.run[i]; return [lerp(a[0], b[0], u), lerp(a[1], b[1], u)]; };
    let s = (L[L.length - 1] - t.wide) / 2; g.font = FONT; g.textBaseline = "alphabetic"; g.textAlign = "center"; g.fillStyle = /fold|collar/.test(t.face) ? "#FFD2CC" : "#FFFFFF";
    for (const ch of t.text) { const w = g.measureText(ch).width, [x, y] = at(s + w / 2), a = at(s - 3), b = at(s + w + 3); g.save(); g.translate(x, y); g.rotate(Math.atan2(b[1] - a[1], b[0] - a[0])); g.fillText(ch, 0, 4.4); g.restore(); s += w + TRACK; }
    g.textAlign = "left";
  }

  /** The low country around the object: the same files as a slow swell, a few faint lines, gone before the words. */
  function country(g, D, cfg) {
    const loc = Object.values(cfg.files).flat().map((f) => f[1]), rank = loc.map((l) => loc.filter((x) => x < l).length / loc.length), k = (i, j) => rank[(i * 73 + j * 151) % rank.length];
    const swell = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(k(i, j), k(i + 1, j), u), lerp(k(i, j + 1), k(i + 1, j + 1), u), v); };
    const F = new Float32Array(N); for (let o = 0; o < N; o++) { const x = (o % GW) * Q, y = Math.floor(o / GW) * Q; F[o] = 1 + (x * 0.35 + y) / 95 + 2.1 * swell(x / 210 + 3, y / 210 + 3) + 0.35 * swell(x / 70 + 9, y / 70 + 9); if (!(o % GW) || o % GW === GW - 1 || o < GW || o >= N - GW) F[o] = -1; }
    g.save(); for (const f of D.faces) { const q = new Path2D(); q.rect(0, 0, W, H); q.addPath(pathOf(f)); g.clip(q, "evenodd"); }
    g.lineWidth = 0.9; g.strokeStyle = "#1B2F4A";
    const quiet = cfg.type.base - 40 - cfg.type.lines.length * cfg.type.size;
    // drawn a little larger than the sheet, so the lines run off it; closed rings are left out
    const bleed = ([x, y]) => [(x - W / 2) * 1.02 + W / 2, (y - H / 2) * 1.02 + H / 2];
    for (let l = 1.5; l < 20; l++) for (const p of trace(F, l)) { if (!p.some((a) => a[0] < 3 || a[1] < 3 || a[0] > W - 3 || a[1] > H - 3)) continue; p.forEach((q, i) => { const a = bleed(q), b = bleed(p[(i + 1) % p.length]); g.globalAlpha = smooth(0, 90, Math.max(quiet - 30 - a[1], a[0] - 520)); if (g.globalAlpha > 0.02) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); } }); }
    g.restore();
  }

  // ---- the plate ------------------------------------------------------------------------------------------------------
  const tone = ([a, b, c], u) => { const p = rgb(u < 0.5 ? a : b), q = rgb(u < 0.5 ? b : c); u = u < 0.5 ? u * 2 : u * 2 - 1; return `rgb(${p.map((v, k) => Math.round(lerp(v, q[k], u))).join()})`; };
  window.contour = async function (cfg) {
    await Promise.all(['600 62px "Inter Display"', '400 13px "Commit Mono"', FONT].map((f) => document.fonts.load(f)));
    const c = document.querySelector("canvas"); c.width = W * Z; c.height = H * Z;
    const g = c.getContext("2d"), D = window.DRAWINGS[cfg.subject], taken = [], plates = [];
    g.fillStyle = GROUND; g.fillRect(0, 0, W * Z, H * Z); g.setTransform(Z, 0, 0, Z, 0, 0); g.lineCap = "round"; g.lineJoin = "round";
    for (const f of D.faces) {
      const S = survey(f, D), towns = settle(f, S, cfg.files[f.id]), F = erode(S, towns, f.id), lines = [];
      for (let k = 1; k <= LAND[f.id].levels + 6; k++) for (const pts of trace(F, k)) if (pts.length > 24 && !mound(F, k, pts)) lines.push({ level: k, pts });
      for (const n of cfg.names.filter((n) => n.face === f.id)) { const t = place(g, n, lines, S, F, towns, taken); if (t) taken.push(t); else console.log("no room for", n.text); }
      plates.push({ f, F, lines });
    }
    country(g, D, cfg);
    const cut = (x, y) => taken.some((t) => t.run.some((q, k) => k % 2 === 0 && Math.hypot(q[0] - x, q[1] - y) < 9.6));
    for (const { f, F, lines } of plates) {
      const ink = INK[f.ink], bins = new Map(); 
      for (const { level, pts } of lines) {
        const n = pts.length, index = level % 5 === 0 && n > 90, keep = pts.map((a) => !cut(a[0], a[1])), first = keep.indexOf(false);
        // a crumb of line left between two gaps says nothing
        if (first >= 0) for (let i = 1, run = 0; i <= n; i++) { if (keep[(first + i) % n]) run++; else { if (run < 14) for (let k = 1; k <= run; k++) keep[(first + i - k) % n] = false; run = 0; } }
        for (let i = 0; i < n; i++) {
          const a = pts[i], b = pts[(i + 1) % n], p = pts[(i + n - 3) % n], q = pts[(i + 4) % n]; if (!keep[i]) continue;
          // light from the upper left: a line is heavy and pale where its slope faces the sun, fine and dim where it turns away
          const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, sun = ((q[1] - p[1]) * SUN[0] - (q[0] - p[0]) * SUN[1]) / l;
          // and never so heavy that two neighbours close up, however steep the ground
          const u = Math.round(smooth(-0.9, 0.95, sun) * 11) / 11, o = Math.round(a[1] / Q) * GW + Math.round(a[0] / Q), gap = (2 * Q) / Math.hypot(F[o + 1] - F[o - 1], F[o + GW] - F[o - GW]);
          const w = Math.round(Math.min(index ? lerp(2.3, 4.4, u) : lerp(1, 2.1, u), gap * (index ? 0.9 : 0.56)) * 5) / 5, key = `${index ? 1 : 0} ${u} ${Math.max(0.6, w)}`;
          if (!bins.has(key)) bins.set(key, new Path2D()); const line = bins.get(key); line.moveTo(a[0], a[1]); line.lineTo(b[0], b[1]);
        }
      }
      for (const [index, u, w, line] of [...bins].map(([k, l]) => [...k.split(" ").map(Number), l]).sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2])) { g.lineWidth = w; g.strokeStyle = tone(ink, index ? 0.2 + 0.8 * u : 0.9 * u); g.stroke(line); }
      g.save(); for (const id of f.under || []) { const q = new Path2D(); q.rect(0, 0, W, H); q.addPath(pathOf(D.faces.find((x) => x.id === id))); g.clip(q, "evenodd"); }
      // the shore takes the same light, so the lit side of a fold is the hardest line on the sheet
      rings(f).forEach((r, hole) => { const turn = Math.sign(r.reduce((n, a, i) => n + a[0] * r[(i + 1) % r.length][1] - r[(i + 1) % r.length][0] * a[1], 0)) * (hole ? -1 : 1); r.forEach((a, i) => { const b = r[(i + 1) % r.length], l = Math.hypot(b[0] - a[0], b[1] - a[1]), sun = (turn * -((b[1] - a[1]) * SUN[0] - (b[0] - a[0]) * SUN[1])) / l, u = smooth(-0.9, 0.95, sun); g.lineWidth = lerp(2.2, 3.6, u); g.strokeStyle = tone(ink, 0.42 + 0.58 * u); g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }); });
      g.restore();
    }
    taken.forEach((t) => letter(g, t));
    words(g, cfg, "#FFFFFF", "#8C9BB4");
    return taken.map((t) => `${t.text} ${t.off}`).join(", ");
  };
})();
