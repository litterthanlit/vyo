// The grit dial. Runs in the page after collage.js, on top of the clean print, and only when cfg.grit > 0.
//   build(cfg, planes) -> { frags, bites, shed }   every scrap, hole and loose piece, as data
//   paint(ctx, cfg, build) -> pastes them in order
// A scrap is a corner `o` and two sides `u`, `v`. Some follow the perspective of their face, some are pasted
// square to the sheet, as the original's all were. A busy file (many imports in and out) gathers more scraps, so
// density is uneven and quiet files stay as calm paper.
(function () {
  "use strict";
  const { at, dist, mix, clamp, shape, outline, light, mulberry32, RAMP, GROUND } = window.__collage;
  const EXTRA = { ice: ["#7ef2e8", "#22d6cf", "#fffdf6", "#1450f0", "#2a1ca0"], blue: ["#1d1178", "#2a1aa6", "#1fb4ff", "#1fd0cc", "#0c0a48"], deep: ["#1a3fe0", "#1552ff", "#070522", "#4a35e6"], fire: ["#ffc85a", "#8c0820", "#ff2d4c", "#ffd98a"] };
  const HOT = ["#c4f84a", "#c4f84a", "#d04bff", "#ff2f8e", "#ffd24a", "#ffd24a", "#fffdf6", "#fffdf6"];
  const pick = (a, r) => a[Math.floor(r() * a.length)];
  const lum = c => { const n = parseInt(c.slice(1), 16); return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255; };
  const toLine = (p, a, b) => { const l = dist(a, b) ** 2 || 1, k = clamp(((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / l); return dist(p, mix(a, b, k)); };
  const pathOf = pts => { const p = new Path2D(); pts.forEach(([x, y], i) => p[i ? "lineTo" : "moveTo"](x, y)); return p; };

  function build(cfg, planes, ctx) {
    const g = cfg.grit, rand = mulberry32(cfg.seed ^ 0x9e3779b9), frags = [], bites = [], shed = [];
    const probe = (path, [x, y], w) => { ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.lineWidth = w || 1; const r = w ? ctx.isPointInStroke(path, x, y) : ctx.isPointInPath(path, x, y); ctx.restore(); return r; };
    const bodies = cfg.faces.map(f => pathOf([...outline(f), outline(f)[0]]));
    const inside = p => bodies.some(b => probe(b, p));
    const edges = cfg.edges.map(e => ({ ...e, path: pathOf(e.line) }));
    const accents = cfg.faces.map((f, i) => ({ f, i })).filter(x => x.f.accent);
    const toFold = p => accents.some(x => probe(bodies[x.i], p)) ? 0 : Math.min(...accents.flatMap(x => { const o = outline(x.f); return o.map((a, i) => toLine(p, a, o[(i + 1) % o.length])); }));
    // A scrap may hang over the outline a little: a hair on a leading edge, more on a trailing one.
    const sits = q => q.flatMap((p, i) => [p, mix(p, q[(i + 1) % 4], 0.5)]).every(p => inside(p) || edges.some(e => probe(e.path, p, 2 * (1.5 + g * e.loose * 13))));
    const corners = (o, u, v) => [o, [o[0] + u[0], o[1] + u[1]], [o[0] + u[0] + v[0], o[1] + u[1] + v[1]], [o[0] + v[0], o[1] + v[1]]];

    function place(face, id, s, t, w, h, square) {
      const c = at(face, s, t);
      let u = [w, 0], v = [0, h];
      if (!square) {
        const a = at(face, s + 0.01, t), b = at(face, s, clamp(t + 0.01, 0, 1.02)), la = dist(a, c) || 1, lb = dist(b, c) || 1;
        u = [(a[0] - c[0]) / la * w, (a[1] - c[1]) / la * w]; v = [(b[0] - c[0]) / lb * h, (b[1] - c[1]) / lb * h];
      }
      const snap = square ? x => Math.round(x * 2) / 2 : x => x;
      return { face: id, c, o: [snap(c[0] - (u[0] + v[0]) / 2), snap(c[1] - (u[1] + v[1]) / 2)], u: u.map(snap), v: v.map(snap), square };
    }
    const colour = (face, s, t, loose) => {
      if (rand() < 0.05 + 0.10 * g * loose) return pick(EXTRA[face.ramp], rand);
      const ramp = RAMP[face.ramp], l = light(face, s, t) + (rand() - 0.5) * (0.42 + 0.5 * g) * loose;
      return ramp[clamp(Math.round(l * (ramp.length - 1)), 0, ramp.length - 1)];
    };
    // Print on a scrap takes a light or a dark ink, whichever the paper needs.
    const ink = (face, color) => { const l = lum(color); return face.ramp === "fire" ? (l < 0.45 ? "#ffb35a" : "#a80a22") : l < 0.2 ? pick(["#5a8cff", "#3f5cff", "#9adfff"], rand) : l < 0.45 ? pick(["#0c0c5c", "#a8e8ff", "#eafcff"], rand) : pick(["#0d2cc0", "#1450f0", "#ffffff"], rand); };

    for (const plane of planes) {
      if (plane.layer !== "plane") continue;
      const face = cfg.faces[plane.face], r = plane.rect, room = area(shape(face, r)), fold = face.accent;
      const busy = plane.heat, n = room * (0.0015 + 0.0205 * g) * (0.45 * g + (1.9 - 0.4 * g) * busy ** (2 - g)) * (fold ? 0.55 : 1);
      for (let i = 0; i < n + rand(); i++) {
        const s = face.fan ? Math.sqrt(r.s0 ** 2 + (r.s1 ** 2 - r.s0 ** 2) * rand()) : r.s0 + (r.s1 - r.s0) * rand(), t = r.t0 + (r.t1 - r.t0) * rand();
        const across = dist(at(face, s, 0), at(face, s, 1)), roll = rand();
        // Slabs, sheets, strips and chips. The fold is built of blocks, so it keeps its weight.
        let w, h;
        if (roll < 0.012 * g) { w = 46 + rand() * 50; h = 22 + rand() * 26; } else if (roll < (fold ? 0.55 : 0.30)) { w = 14 + rand() ** 1.7 * (26 + 34 * g); h = 8 + rand() ** 1.7 * (12 + 16 * g); } else if (roll < (fold ? 0.66 : 0.60)) { w = 14 + rand() ** 1.5 * 42; h = 2 + rand() * 5; } else { w = 2.5 + rand() * 7; h = 2.5 + rand() * 6; }
        if (rand() < 0.3) [w, h] = [h, w];
        const cap = Math.max(3, Math.min(across * 0.6, fold ? 32 : 999)); w = Math.min(w, cap * (fold ? 1.3 : 1.8)); h = Math.min(h, cap);
        const big = Math.min(w, h), p = place(face, plane.face, s, t, w, h, rand() < 0.08 + 0.76 * g || (fold && big > 9 && rand() < 0.5));
        if (!sits(corners(p.o, p.u, p.v))) continue;
        const color = colour(face, s, t, 1), k = rand();
        p.color = color; p.ink = ink(face, color); p.loc = plane.loc; p.seed = rand();
        p.kind = big > 9 ? (k < 0.30 ? "plain" : k < 0.62 ? "code" : k < 0.74 ? "bars" : k < 0.86 ? "mesh" : k < 0.95 ? "turn" : "box") : big > 5 && k < 0.35 ? "bars" : "plain";
        p.z = rand() * 0.75 + (big < 7 ? 0.25 : 0) + (fold ? 0.6 : 0);
        frags.push(p);
      }
    }
    // Hot colours: rare, thickest beside the fold, in busy files.
    const plain = planes.filter(p => p.layer === "plane" && !cfg.faces[p.face].accent);
    const spread = 34 + 50 * g;
    for (let i = 0, want = 6500 * g; i < want; i++) {
      const plane = pick(plain, rand), face = cfg.faces[plane.face], r = plane.rect, s = r.s0 + (r.s1 - r.s0) * rand(), t = r.t0 + (r.t1 - r.t0) * rand(), d = toFold(at(face, s, t));
      const scrap = rand() < 0.4; // a scrap of the fold itself, blown into its neighbour
      if (rand() > (scrap ? 0.32 * Math.exp(-d / (spread * 0.6)) : 0.20 * Math.exp(-d / spread) + 0.012) * (0.3 + plane.heat)) continue;
      const big = rand() < 0.16, w = big ? 14 + rand() * 24 : 2.5 + rand() * 5, h = big ? 6 + rand() * 11 : 2.5 + rand() * 4;
      const p = place(face, plane.face, s, t, rand() < 0.25 ? h : w, h, rand() < 0.4 + 0.5 * g);
      if (!sits(corners(p.o, p.u, p.v))) continue;
      p.color = scrap ? pick(RAMP.fire, rand) : pick(HOT, rand); p.ink = scrap ? "#7a0820" : "#1a1a9c"; p.seed = rand(); p.loc = plane.loc;
      p.kind = big ? pick(["code", "mesh", "bars", "plain"], rand) : "plain"; p.z = 1.05 + rand() * 0.2; p.hot = scrap;
      frags.push(p);
    }
    frags.sort((a, b) => a.z - b.z);

    // Holes. They thin out inward from the outline, and only a trailing edge is eaten deeply.
    for (const e of edges) {
      const len = e.line.slice(1).reduce((n, p, i) => n + dist(p, e.line[i]), 0), reach = (e.reach || 10) * g;
      const n = len * (0.05 + 0.34 * e.loose * Math.sqrt((e.reach || 10) / 30)) * g;
      for (let i = 0; i < n; i++) {
        let k = rand() * len, j = 0; while (j < e.line.length - 2 && k > dist(e.line[j], e.line[j + 1])) k -= dist(e.line[j], e.line[j + 1]), j++;
        const a = e.line[j], b = e.line[j + 1], l = dist(a, b), p = mix(a, b, clamp(k / l));
        let nrm = [(b[1] - a[1]) / l, (a[0] - b[0]) / l];
        const in1 = inside([p[0] + nrm[0] * 3, p[1] + nrm[1] * 3]), in2 = inside([p[0] - nrm[0] * 3, p[1] - nrm[1] * 3]);
        if (in1 && in2) continue; // another face lies over this stretch
        if (!in1) nrm = nrm.map(x => -x);
        const deep = rand() ** 3, d = deep * reach, z = (1 - 0.75 * deep) * (4 + 13 * e.loose);
        const w = z * (0.6 + rand() * 1.5), h = z * (0.4 + rand() * 0.8);
        bites.push([Math.round((p[0] + nrm[0] * d - w / 2) * 2) / 2, Math.round((p[1] + nrm[1] * d - h / 2) * 2) / 2, w, h]);
      }
    }

    // Loose pieces: each one is a file that has left its face. Bigger files hang near the edge, small ones carry.
    const mouths = edges.filter(e => e.shed), sum = mouths.reduce((n, e) => n + e.shed, 0);
    for (const file of cfg.loose) {
      let k = rand() * sum, e = mouths.find(m => (k -= m.shed) <= 0) || mouths[0];
      const face = cfg.faces[e.face], from = mix(e.line[0], e.line[e.line.length - 1], rand());
      const z = Math.min(1.6 + Math.sqrt(file.loc) * 0.42, 15), far = rand() ** 1.7 * e.carry * (0.5 + 0.5 * g) * (5.5 / (z + 3.5));
      const fan = (rand() - 0.5) * 0.9, dir = [e.dir[0] - e.dir[1] * fan, e.dir[1] + e.dir[0] * fan];
      const back = rand() * (e.reach || 0) * 0.7 * g; // it lets go from inside the eaten edge
      const w = z * (0.8 + rand() * 0.9), h = z * (0.5 + rand() * 0.5), o = [from[0] + dir[0] * (far - back) - w / 2, from[1] + dir[1] * (far - back) - h / 2].map(x => Math.round(x * 2) / 2);
      if (cfg.keep.some(([x0, y0, x1, y1]) => o[0] + w > x0 && o[0] < x1 && o[1] + h > y0 && o[1] < y1)) continue;
      const hot = rand(), color = hot < 0.04 ? pick(HOT, rand) : hot < 0.08 ? pick(RAMP.fire, rand) : colour(face, 0.9, rand(), 1.3);
      shed.push({ face: e.face, o, u: [w, 0], v: [0, h], color, ink: ink(face, color), kind: z > 8 ? "code" : "plain", loc: file.loc, seed: rand(), path: file.path });
    }
    return { frags, bites, shed };
  }
  const area = p => Math.abs(p.reduce((n, a, i) => { const b = p[(i + 1) % p.length]; return n + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

  function scrap(ctx, p, shadow) {
    const W = Math.hypot(...p.u), H = Math.hypot(...p.v), rnd = mulberry32(Math.floor(p.seed * 1e9));
    ctx.save(); ctx.transform(p.u[0] / W, p.u[1] / W, p.v[0] / H, p.v[1] / H, p.o[0], p.o[1]);
    if (shadow) { ctx.fillStyle = "rgba(3,3,40,.45)"; ctx.fillRect(0.6, 0.8, W, H); }
    ctx.fillStyle = p.color; ctx.fillRect(0, 0, W, H); ctx.fillStyle = p.ink;
    if (p.kind === "turn") { const g = ctx.createLinearGradient(0, 0, rnd() < 0.5 ? W : 0, H); g.addColorStop(0, p.color); g.addColorStop(1, p.ink); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
    if (p.kind === "bars") { const up = rnd() < 0.5, step = 3 + Math.floor(rnd() * 3); for (let i = 1; i < (up ? W : H) - 1; i += step) up ? ctx.fillRect(i, 0, step / 2, H) : ctx.fillRect(0, i, W, step / 2); }
    if (p.kind === "mesh") for (let y = 1; y < H - 1; y += 3) for (let x = 1; x < W - 1; x += 3) ctx.fillRect(x, y, 1.5, 1.5);
    if (p.kind === "box") { ctx.fillRect(2, 2, W - 4, H - 4); ctx.fillStyle = p.color; ctx.fillRect(3.5, 3.5, W - 7, H - 7); }
    if (p.kind === "code") for (let y = 2.5, row = 0; y < H - 2 && row < Math.ceil(p.loc / 8); y += 3, row++) {
      let x = 2.5 + Math.floor(rnd() * 3) * 3; const end = W - 2.5 - rnd() * W * 0.5; if (rnd() < 0.1) continue;
      while (x < end) { const w = Math.min(end - x, 2 + rnd() * 9); ctx.fillRect(x, y, w, 1.2); x += w + 1.8; }
    }
    ctx.restore();
  }

  function paint(ctx, cfg, { frags, bites, shed }) {
    const g = cfg.grit;
    for (const p of frags) scrap(ctx, p, Math.min(Math.hypot(...p.u), Math.hypot(...p.v)) > 5);
    ctx.fillStyle = GROUND; for (const b of bites) ctx.fillRect(...b);
    for (const p of shed) scrap(ctx, p);
    // The fold is the one light in the picture. Its glare is a blurred print of itself, laid over what is there.
    const glow = document.createElement("canvas"); glow.width = 1680; glow.height = 2380;
    const c = glow.getContext("2d"); c.scale(2, 2);
    c.fillStyle = "#ff3212"; cfg.faces.filter(f => f.accent).forEach(f => c.fill(pathOf(outline(f))));
    frags.filter(p => p.hot).forEach(p => scrap(c, p));
    for (const b of bites) c.clearRect(...b); // what is torn away gives no light
    ctx.save(); ctx.globalCompositeOperation = "screen";
    for (const [px, a] of [[7, 0.32], [30, 0.42]]) { ctx.filter = `blur(${px * 2}px)`; ctx.globalAlpha = a * Math.sqrt(g); ctx.drawImage(glow, 0, 0, 840, 1190); }
    ctx.restore();
  }
  window.__grit = { build, paint };
})();
