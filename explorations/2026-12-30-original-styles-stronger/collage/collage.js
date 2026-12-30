// Collage, strengthened. Runs in the page. Two steps, kept apart so motion can reuse the first:
//   cut(cfg)   -> [{ face, layer, rect, ... }]  every piece of paper, as data
//   paint(ctx) -> draws the pieces in order
// A face is a quad p0 p1 p2 p3 with its own coordinates: s runs from the p0p1 end to the p3p2 end, t across.
// When p0 = p1 the face is a fan and every cut runs to that point, which is what gives the paper perspective.
(function () {
  "use strict";
  const GROUND = "#050507", INK = "#F5F2EA";

  const RAMP = {
    ice: ["#0f5cf2", "#1684ff", "#1fa9ff", "#46ccff", "#83e4ff", "#bdf3ff", "#ecfdff"],
    deep: ["#0a0833", "#110c4a", "#191266", "#221884", "#2d20a6", "#3d2ccc"],
    blue: ["#0a1c93", "#1029bd", "#1539e6", "#1a50ff", "#1f6dff", "#2b90ff", "#55bcff"],
    fire: ["#a80a22", "#d80f2a", "#f81f26", "#ff3a1e", "#ff5a1a", "#ff8124", "#ffab45"],
  };

  // Shadows are the face's own dark, not black, so pasted pieces lie flat like paper.
  const SHADOW = { ice: "rgba(6,40,150,.62)", deep: "rgba(3,2,20,.6)", blue: "rgba(5,10,84,.6)", fire: "rgba(110,0,20,.6)" };

  function mulberry32(a) {
    return () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  // A face with an `arc` is a sector of a ring: s runs outward, t round it.
  const onArc = (a, s, t) => { const r = a.r0 + (a.r1 - a.r0) * s, w = a.a0 + (a.a1 - a.a0) * t; return [a.c[0] + r * Math.cos(w), a.c[1] + r * Math.sin(w)]; };
  const at = (f, s, t) => f.arc ? onArc(f.arc, s, t) : mix(mix(f.quad[0], f.quad[1], t), mix(f.quad[3], f.quad[2], t), s);
  const quadOf = (f, r) => [at(f, r.s0, r.t0), at(f, r.s0, r.t1), at(f, r.s1, r.t1), at(f, r.s1, r.t0)];
  const shape = (f, r) => {
    if (!f.arc) return quadOf(f, r);
    const n = Math.max(1, Math.ceil((r.t1 - r.t0) * 14)), row = Array.from({ length: n + 1 }, (_, i) => r.t0 + (r.t1 - r.t0) * i / n);
    return [...row.map(t => at(f, r.s0, t)), ...row.reverse().map(t => at(f, r.s1, t))];
  };
  const outline = f => f.clip || shape(f, { s0: 0, s1: 1, t0: 0, t1: 1 });
  const light = (f, s, t) => { const [a, b, c, d] = f.light; return (a + (b - a) * t) * (1 - s) + (d + (c - d) * t) * s; };
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const area = p => Math.abs(p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

  // Keep the part of polygon `p` inside convex polygon `c`.
  function clip(p, c) {
    if (!c) return p;
    const turn = Math.sign(c.reduce((n, a, i) => { const b = c[(i + 1) % c.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0));
    for (let i = 0; i < c.length && p.length; i++) {
      const a = c[i], b = c[(i + 1) % c.length];
      const side = q => turn * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]));
      const out = [];
      p.forEach((q, j) => {
        const r = p[(j + 1) % p.length], x = side(q), y = side(r);
        if (x >= 0) out.push(q);
        if ((x >= 0) !== (y >= 0)) out.push(mix(q, r, x / (x - y)));
      });
      p = out;
    }
    return p;
  }

  // The base layer. One piece per source file, its area set by the file's lines. The list is split again and
  // again; the small half always goes to the side nearest an edge that gathers detail, so big planes stay calm.
  function treemap(face, files, rand) {
    const out = [], room = r => area(clip(quadOf(face, r), face.clip));
    const g = face.gather;
    (function split(list, r) {
      if (list.length === 1) { out.push({ ...r, file: list[0] }); return; }
      const m = { s: (r.s0 + r.s1) / 2, t: (r.t0 + r.t1) / 2 };
      const long = dist(at(face, r.s0, m.t), at(face, r.s1, m.t)), wide = dist(at(face, m.s, r.t0), at(face, m.s, r.t1));
      const alongS = long > wide * face.grain * (0.8 + rand() * 0.5);
      const total = list.reduce((n, f) => n + f.w, 0);
      const want = 0.42 + rand() * 0.22;
      let k = 0, sum = 0;
      while (k < list.length - 1 && (k === 0 || sum + list[k].w / 2 < total * want)) sum += list[k++].w;
      const big = list.slice(0, k), small = list.slice(k), share = sum / total;
      const [a0, a1, lo, hi] = alongS ? ["s0", "s1", g.s0, g.s1] : ["t0", "t1", g.t0, g.t1];
      const near = lo * (1 - r[a0]) > hi * r[a1] || (lo === hi && rand() < 0.5); // small half first?
      const first = near ? 1 - share : share, full = room(r);
      let x0 = r[a0], x1 = r[a1];
      for (let i = 0; i < 24; i++) {
        const x = (x0 + x1) / 2;
        if (room({ ...r, [a1]: x }) < full * first) x0 = x; else x1 = x;
      }
      const lowSide = { ...r, [a1]: x0 }, highSide = { ...r, [a0]: x0 };
      split(big, near ? highSide : lowSide);
      split(small, near ? lowSide : highSide);
    })(files, { s0: 0, s1: 1, t0: 0, t1: 1 });
    return out;
  }

  // How far a spot is from the nearest side that gathers detail, in px; a side with less pull counts as further.
  function edge(face, s, t, z) {
    const g = face.gather;
    return Math.min(...[[g.s1, (1 - s) * z.s], [g.t0, t * z.t], [g.t1, (1 - t) * z.t], [g.s0, face.fan ? 1e9 : s * z.s]].map(([k, v]) => k ? v / k : 1e9));
  }

  function shade(face, r, rand, jitter) {
    const s = (r.s0 + r.s1) / 2, t = (r.t0 + r.t1) / 2, ramp = RAMP[face.ramp], l = light(face, s, t);
    return clamp(Math.round((l + (rand() - 0.5) * jitter) * (ramp.length - 1)), 0, ramp.length - 1);
  }

  function cut(cfg) {
    const rand = mulberry32(cfg.seed), pieces = [];
    cfg.faces.forEach((face, id) => {
      const ramp = RAMP[face.ramp];
      const size = (s, t) => ({ s: dist(at(face, 0, t), at(face, 1, t)), t: dist(at(face, s, 0), at(face, s, 1)) || 1 });
      for (const r of treemap(face, face.files, rand)) {
        // The far end is cut in short steps, each piece by its own scissors. The sides stay on the ruler.
        if (face.step && r.s1 > 0.9999 && size(1, 0.5).t * (r.t1 - r.t0) > 17) r.s1 -= Math.floor(rand() * 4) * face.step;
        const tone = shade(face, r, rand, face.jitter), px = Math.sqrt(area(clip(quadOf(face, r), face.clip)));
        const roll = rand();
        const kind = px > 46 ? (roll < 0.5 ? "plain" : roll < 0.78 ? "code" : "turn")
          : px > 20 ? (roll < 0.34 ? "plain" : roll < 0.56 ? "code" : roll < 0.72 ? "bars" : roll < 0.86 ? "dots" : "turn")
          : roll < 0.8 ? "plain" : "bars";
        const up = tone < 2 || (tone < ramp.length - 2 && rand() < 0.5);
        pieces.push({ face: id, layer: "plane", rect: r, color: ramp[tone], detail: ramp[clamp(tone + (up ? 1 : -1) * (kind === "turn" ? 1 : 2), 0, ramp.length - 1)], kind, seed: rand(), loc: r.file.loc, heat: r.file.heat });
      }
      // The middle layer: patches pasted across the seams, thinning towards the calm middle of the face.
      const room = area(clip(quadOf(face, { s0: 0, s1: 1, t0: 0, t1: 1 }), face.clip));
      for (let i = 0, n = room * (face.patch ?? 0.0045); i < n; i++) {
        const s = Math.sqrt(rand()) * 0.97, t = rand(), z = size(s, t), d = edge(face, s, t, z);
        if (rand() > 0.03 + Math.exp(-d / 30)) continue;
        const w = 12 + rand() ** 2 * 62, h = Math.min(z.t * 0.3, 5 + rand() ** 1.6 * 22);
        const r = { s0: s - w / 2 / z.s, s1: s + w / 2 / z.s, t0: t - h / 2 / z.t, t1: t + h / 2 / z.t };
        if (r.s1 > 1 - (face.step || 0) * 3 || r.s0 < 0.02) continue;
        const tone = shade(face, r, rand, face.jitter * 2), k = rand();
        pieces.push({ face: id, layer: "patch", rect: r, color: ramp[tone], detail: ramp[clamp(tone + (tone > 2 ? -2 : 2), 0, ramp.length - 1)], kind: k < 0.5 ? "plain" : k < 0.65 ? "code" : k < 0.8 ? "bars" : k < 0.9 ? "dots" : "turn", seed: rand(), loc: 99 });
      }
      // The fine layer: slips and chips, dense along the gathering edges, absent from the calm middle.
      for (let i = 0, n = room * face.fine; i < n; i++) {
        const s = Math.sqrt(rand()), t = rand(), z = size(s, t), d = edge(face, s, t, z);
        if (rand() > Math.exp(-d / 15)) continue;
        const slip = rand() < 0.4, k = 0.6 + Math.min(1, d / 40);
        const w = (slip ? 14 + rand() * 38 : 2.5 + rand() * 9) * k, h = (slip ? 2 + rand() * 4 : 2 + rand() * 6) * k;
        const r = { s0: s - w / 2 / z.s, s1: s + w / 2 / z.s, t0: t - h / 2 / z.t, t1: t + h / 2 / z.t };
        if (r.s1 > 1 - (face.step || 0) * 3 || r.s0 < 0.01 || r.t0 < 0 || r.t1 > 1) continue;
        const tone = shade(face, r, rand, face.jitter * 2.1);
        pieces.push({ face: id, layer: "chip", rect: r, color: ramp[tone], detail: ramp[clamp(tone + 2, 0, ramp.length - 1)], kind: slip && rand() < 0.25 ? "bars" : "plain", seed: rand() });
      }
      for (const [s, t, w, h] of face.sparks || []) {
        const z = size(s, t);
        pieces.push({ face: id, layer: "spark", rect: { s0: s, s1: s + w / z.s, t0: t, t1: t + h / z.t }, color: "#ffffff", detail: "#ffffff", kind: "plain", seed: 0 });
      }
      for (const [s, t, w, h, tone] of face.leaving || []) {
        const z = size(1, 0.5);
        pieces.push({ face: id, layer: "leaving", rect: { s0: s, s1: s + w / z.s, t0: t, t1: t + h / z.t }, color: ramp[tone], detail: ramp[tone], kind: "plain", seed: 0 });
      }
    });
    return pieces;
  }

  function paint(ctx, cfg, pieces) {
    const poly = (p, dx = 0, dy = 0) => { ctx.beginPath(); p.forEach(([x, y], i) => ctx[i ? "lineTo" : "moveTo"](x + dx, y + dy)); ctx.closePath(); };
    const path = pts => { poly(pts); ctx.fill(); };
    cfg.faces.forEach((face, id) => {
      const mine = pieces.filter(p => p.face === id);
      const edge = outline(face);
      for (const p of mine) {
        ctx.save();
        if (p.layer !== "leaving") { poly(edge); ctx.clip(); }
        const r = p.rect, q = quadOf(face, r);
        if (p.layer === "patch") { ctx.fillStyle = SHADOW[face.ramp]; poly(q, 0.55, 0.85); ctx.fill(); }
        if (p.layer === "chip") { ctx.fillStyle = SHADOW[face.ramp]; poly(q, 0.4, 0.7); ctx.fill(); }
        ctx.fillStyle = p.color; ctx.strokeStyle = p.color; ctx.lineWidth = 0.5;
        path(shape(face, r)); if (p.layer === "plane") ctx.stroke();
        const S = dist(mix(q[0], q[1], 0.5), mix(q[3], q[2], 0.5)), T = dist(mix(q[0], q[3], 0.5), mix(q[1], q[2], 0.5));
        const cell = (a, b, c, d) => path(shape(face, { s0: r.s0 + (r.s1 - r.s0) * a, s1: r.s0 + (r.s1 - r.s0) * b, t0: r.t0 + (r.t1 - r.t0) * c, t1: r.t0 + (r.t1 - r.t0) * d }));
        ctx.fillStyle = p.detail;
        const rnd = mulberry32(Math.floor(p.seed * 1e9));
        if (p.kind === "turn") { // light turning over the sheet
          const a = mix(q[0], q[1], 0.5), b = mix(q[3], q[2], 0.5), g = ctx.createLinearGradient(...a, ...b);
          g.addColorStop(0, p.color); g.addColorStop(1, p.detail); ctx.fillStyle = g; path(shape(face, r));
        } else if (p.kind === "bars") {
          const along = rnd() < 0.5, n = Math.max(2, Math.round((along ? T : S) / (3 + rnd() * 2)));
          for (let i = 0; i < n; i += 2) along ? cell(0, 1, i / n, (i + 1) / n) : cell(i / n, (i + 1) / n, 0, 1);
        } else if (p.kind === "dots") {
          const n = Math.round(S / 3.4), m = Math.round(T / 3.4);
          for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) cell((i + 0.25) / n, (i + 0.75) / n, (j + 0.25) / m, (j + 0.75) / m);
        } else if (p.kind === "code") { // rows of a listing, one row per few lines of the file
          const rows = Math.min(Math.floor((T - 7) / 3.4), Math.ceil(p.loc / 12));
          const pad = 4 / S, pitch = 3.4 / T, top = 4 / T;
          for (let i = 0; i < rows; i++) {
            let a = pad + Math.floor(rnd() * 3) * 4 / S; const end = pad + (1 - 2 * pad) * (0.3 + rnd() * 0.65);
            if (rnd() < 0.12) continue;
            while (a < end) { const b = Math.min(end, a + (3 + rnd() * 13) / S); cell(a, b, top + i * pitch, top + i * pitch + 1.2 / T); a = b + 2 / S; }
          }
        }
        if ((p.layer === "plane" || p.layer === "patch") && T > 7 && S > 7) { // the cut: a lit lip on one side, a hair of shadow on the other
          ctx.lineWidth = 0.5;
          ctx.strokeStyle = "rgba(255,255,255,.20)"; ctx.beginPath(); ctx.moveTo(...q[0]); ctx.lineTo(...q[3]); ctx.stroke();
          ctx.strokeStyle = "rgba(2,2,14,.55)"; ctx.beginPath(); ctx.moveTo(...q[1]); ctx.lineTo(...q[2]); ctx.lineTo(...q[3]); ctx.stroke();
        }
        ctx.restore();
      }
      cfg.creases.filter(c => (c[4] ?? cfg.faces.length - 1) === id).forEach(crease);
    });
    // One thin black line where two faces meet, tapering to the point they share. The fifth value names the
    // face it is drawn after, so a later face can lie over it.
    function crease([a, b, wa, wb]) {
      ctx.fillStyle = GROUND;
      const l = dist(a, b), n = [(b[1] - a[1]) / l / 2, (a[0] - b[0]) / l / 2];
      path([[a[0] + n[0] * wa, a[1] + n[1] * wa], [b[0] + n[0] * wb, b[1] + n[1] * wb], [b[0] - n[0] * wb, b[1] - n[1] * wb], [a[0] - n[0] * wa, a[1] - n[1] * wa]]);
    }
  }

  function type(ctx, cfg) {
    const { x, nameY, nameSize, headY, headSize } = cfg.type;
    ctx.fillStyle = INK; ctx.textBaseline = "alphabetic";
    ctx.font = `400 ${nameSize}px Newsreader`; ctx.letterSpacing = `${-nameSize * 0.022}px`;
    ctx.fillText(cfg.name, x + ctx.measureText(cfg.name).actualBoundingBoxLeft, nameY);
    ctx.font = `600 ${headSize}px "Inter Display"`; ctx.letterSpacing = `${-headSize * 0.012}px`;
    ctx.fillText(cfg.headline, x, headY);
  }

  window.__collage = { cut, paint, type, at, dist, mix, clamp, shape, outline, light, mulberry32, RAMP, GROUND };
})();
