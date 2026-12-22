// Browser module. Turn a drawing into contour lines once, then draw those lines at any phase
// of the loop. Playback, the still and frame-by-frame export all share the same painter.
(function () {
  "use strict";

  const W = 840, H = 1190, STAGE = 900, CX = W / 2, CY = 440;
  const SETUP = {
    longest: 772, res: 2, accentRadius: 30, moat: 3, softness: 0.34, relax: 0.7, tilt: 0.55, light: Math.atan2(0.8, 0.6),
    inset: 1.5, step: 2.35, open: 1.035, crest: 0.965, summit: 0.025, minRadius: 5, speck: 16, fan: 7, tolerance: 0.04,
    haloSoftness: 14, halo: [4, 9, 15, 22],
  };
  const LOOK = {
    fine: 0.82, heavy: 1.85, edge: 1.4, hotWeight: 1.1, shade: 0.3, haze: "#4f6f9a", haloAlpha: 0.8,
    blue: [[0, "#2d69cc"], [0.35, "#4a90e6"], [0.7, "#8fcbff"], [1, "#f3faff"]],
    red: [[0, "#d41f30"], [0.5, "#ff3b32"], [1, "#ff7a5c"]],
  };

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;


  // ---------------------------------------------------------------- the drawing
  function leafShapes(svg) {
    const out = [];
    for (const el of svg.querySelectorAll("path,rect,circle,ellipse,polygon,polyline,line")) {
      if (el.closest("defs,clipPath,mask,pattern,symbol")) continue;
      const cs = getComputedStyle(el);
      const fill = cs.fill, stroke = cs.stroke;
      const hasFill = fill && fill !== "none", hasStroke = stroke && stroke !== "none" && parseFloat(cs.strokeWidth) > 0;
      if (!hasFill && !hasStroke) continue;
      const paint = hasFill ? fill : stroke;
      out.push({ el, hasFill, hasStroke, ...colourOf(svg, paint) });
    }
    return out;
  }

  function colourOf(svg, paint) {
    const ref = /url\(["']?#([^"')]+)/.exec(paint);
    const read = c => { const m = c.match(/[\d.]+/g).map(Number); return [m[0] / 255, m[1] / 255, m[2] / 255]; };
    let rgb, key = paint;
    if (ref) {
      key = ref[1];
      const stops = [...svg.querySelectorAll("#" + CSS.escape(key) + " stop")].map(s => read(getComputedStyle(s).stopColor));
      rgb = [0, 1, 2].map(k => stops.reduce((a, s) => a + s[k], 0) / Math.max(1, stops.length));
    } else rgb = read(paint);
    const light = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    return { key, light, ground: Math.max(...rgb) < 0.06, hot: rgb[0] > 0.45 && rgb[0] > 1.7 * Math.max(rgb[1], rgb[2]) };
  }

  // A picture of one shape alone, as white on nothing.
  async function silhouette(svg, shapes, k, view, warp) {
    const copy = svg.cloneNode(true);
    const leaves = [...svg.querySelectorAll("*")], twins = [...copy.querySelectorAll("*")];
    shapes.forEach((s, i) => {
      const twin = twins[leaves.indexOf(s.el)];
      twin.style.fill = i === k && s.hasFill ? "#fff" : "none";
      twin.style.stroke = i === k && s.hasStroke ? "#fff" : "none";
    });
    if (warp) {
      const g = document.createElementNS("http://www.w3.org/2000/svg", "g");
      g.setAttribute("transform", `matrix(${warp.join(" ")})`);
      while (copy.firstChild) g.appendChild(copy.firstChild);
      copy.appendChild(g);
    }
    return async ([x, y, vw, vh], pw, ph) => {
      const attrs = { viewBox: `${x} ${y} ${vw} ${vh}`, width: pw, height: ph, preserveAspectRatio: "none" };
      for (const [n, v] of Object.entries(attrs)) copy.setAttribute(n, v);
      copy.removeAttribute("style");
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new XMLSerializer().serializeToString(copy));
      await img.decode();
      const c = new OffscreenCanvas(pw, ph), g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, pw, ph);
      const px = g.getImageData(0, 0, pw, ph).data, a = new Float32Array(pw * ph);
      for (let i = 0; i < a.length; i++) a[i] = px[4 * i + 3] / 255;
      return a;
    };
  }

  // What the eye sees of each paint, later shapes over earlier ones. Composited at `fine` times the
  // grid and averaged down, so a shared edge lands in the same place from both sides.
  async function visible(svg, shapes, view, w, h, fine, warp) {
    const cast = await Promise.all(shapes.map((s, k) => silhouette(svg, shapes, k, view, s.hot ? warp : null)));
    const layers = new Map(), rows = 200, pw = w * fine;
    for (const s of shapes) if (!s.ground) {
      const key = s.hot ? "accent" : s.key;
      if (!layers.has(key)) layers.set(key, { key, light: s.light, hot: s.hot, cov: new Float32Array(w * h) });
    }
    const order = [...layers.keys()];
    for (let y = 0; y < h; y += rows) {
      const n = Math.min(rows, h - y), ph = n * fine, top = new Int8Array(pw * ph).fill(-1);
      const strip = [view[0], view[1] + view[3] * y / h, view[2], view[3] * n / h];
      for (let k = 0; k < shapes.length; k++) {
        const a = await cast[k](strip, pw, ph), id = shapes[k].ground ? -1 : order.indexOf(shapes[k].hot ? "accent" : shapes[k].key);
        for (let i = 0; i < a.length; i++) if (a[i] >= 0.5) top[i] = id;
      }
      for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
        const id = top[j * pw + i];
        if (id >= 0) layers.get(order[id]).cov[(y + ((j / fine) | 0)) * w + ((i / fine) | 0)] += 1 / (fine * fine);
      }
    }
    return layers;
  }

  // ---------------------------------------------------------------- raster helpers
  function edt(inside, w, h) { // distance in cells from each inside cell to the nearest outside cell
    const INF = 1e12, f = new Float64Array(w * h);
    for (let i = 0; i < f.length; i++) f[i] = inside[i] ? INF : 0;
    const n = Math.max(w, h), v = new Int32Array(n), z = new Float64Array(n + 1), g = new Float64Array(n);
    const pass = (len, get, set) => {
      let k = 0; v[0] = 0; z[0] = -INF; z[1] = INF;
      for (let q = 0; q < len; q++) g[q] = get(q);
      for (let q = 1; q < len; q++) {
        let s;
        do { s = ((g[q] + q * q) - (g[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]); } while (s <= z[k] && --k >= 0);
        k++; v[k] = q; z[k] = s; z[k + 1] = INF;
      }
      k = 0;
      for (let q = 0; q < len; q++) { while (z[k + 1] < q) k++; set(q, (q - v[k]) ** 2 + g[v[k]]); }
    };
    for (let x = 0; x < w; x++) pass(h, y => f[y * w + x], (y, d) => { f[y * w + x] = d; });
    for (let y = 0; y < h; y++) pass(w, x => f[y * w + x], (x, d) => { f[y * w + x] = d; });
    const out = new Float32Array(w * h);
    for (let i = 0; i < f.length; i++) out[i] = Math.sqrt(f[i]);
    return out;
  }

  function components(mask, w, h) {
    const id = new Int32Array(w * h), list = [], stack = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || id[i]) continue;
      const cells = []; id[i] = list.length + 1; stack.push(i);
      while (stack.length) {
        const c = stack.pop(); cells.push(c);
        const x = c % w;
        for (const n of [x > 0 ? c - 1 : -1, x < w - 1 ? c + 1 : -1, c - w, c + w]) {
          if (n >= 0 && n < mask.length && mask[n] && !id[n]) { id[n] = list.length + 1; stack.push(n); }
        }
      }
      list.push(cells);
    }
    return list;
  }

  function soften(a, w, h) { // one [1 2 1] pass each way: hides the pixel grid in antialiased edges
    const b = new Float32Array(a.length), c = new Float32Array(a.length);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; b[i] = (a[x ? i - 1 : i] + 2 * a[i] + a[x < w - 1 ? i + 1 : i]) / 4;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x; c[i] = (b[y ? i - w : i] + 2 * b[i] + b[y < h - 1 ? i + w : i]) / 4;
    }
    return c;
  }

  // Marching squares that joins its segments into closed loops (cell coordinates).
  function isolines(F, w, h, level, box) {
    const [x0, y0, x1, y1] = box, next = new Map(), pos = new Map();
    // Edge ids: horizontal edge at cell i -> 2i, vertical -> 2i+1. Segments keep the high side on the left.
    const H = i => { const k = 2 * i; if (!pos.has(k)) pos.set(k, [i % w + (level - F[i]) / (F[i + 1] - F[i]), (i / w) | 0]); return k; };
    const V = i => { const k = 2 * i + 1; if (!pos.has(k)) pos.set(k, [i % w, ((i / w) | 0) + (level - F[i]) / (F[i + w] - F[i])]); return k; };
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = y * w + x, a = F[i] >= level, b = F[i + 1] >= level, c = F[i + w + 1] >= level, d = F[i + w] >= level;
      const code = (a ? 8 : 0) | (b ? 4 : 0) | (c ? 2 : 0) | (d ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const T = () => H(i), B = () => H(i + w), L = () => V(i), R = () => V(i + 1);
      const link = (p, q) => next.set(p, q);
      switch (code) {
        case 1: link(B(), L()); break;
        case 2: link(R(), B()); break;
        case 3: link(R(), L()); break;
        case 4: link(T(), R()); break;
        case 6: link(T(), B()); break;
        case 7: link(T(), L()); break;
        case 8: link(L(), T()); break;
        case 9: link(B(), T()); break;
        case 11: link(R(), T()); break;
        case 12: link(L(), R()); break;
        case 13: link(B(), R()); break;
        case 14: link(L(), B()); break;
        default: {
          const mid = (F[i] + F[i + 1] + F[i + w] + F[i + w + 1]) / 4 >= level;
          if (code === 5) { if (mid) { link(T(), L()); link(B(), R()); } else { link(T(), R()); link(B(), L()); } }
          else if (mid) { link(L(), B()); link(R(), T()); } else { link(L(), T()); link(R(), B()); }
        }
      }
    }
    const loops = [];
    while (next.size) {
      const start = next.keys().next().value, loop = [];
      let k = start;
      while (next.has(k)) { const n = next.get(k); next.delete(k); loop.push(pos.get(k)); k = n; }
      if (loop.length > 5) loops.push({ pts: loop, closed: k === start });
    }
    return loops;
  }

  // Exact signed distance to the edge polyline, for the few cells beside it.
  function edgeBand(loops, w, h, reach) {
    const dist = new Map();
    for (const { pts } of loops) for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
      const ex = bx - ax, ey = by - ay, len2 = ex * ex + ey * ey || 1e-9;
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by) - reach)); y <= Math.min(h - 1, Math.max(ay, by) + reach); y++) {
        for (let x = Math.max(0, Math.ceil(Math.min(ax, bx) - reach)); x <= Math.min(w - 1, Math.max(ax, bx) + reach); x++) {
          const t = clamp(((x - ax) * ex + (y - ay) * ey) / len2, 0, 1);
          const dx = x - ax - t * ex, dy = y - ay - t * ey, d = Math.hypot(dx, dy), i = y * w + x;
          if (d < reach && !(dist.has(i) && dist.get(i)[0] <= d)) dist.set(i, [d, dx, dy]);
        }
      }
    }
    return dist;
  }

  // A smoothed, tilted distance from the edge. v solves s^2 lap(v) + 2 b s (w . grad v) = v with v = 1
  // on the edge; -s log v is then exactly the distance beside a straight edge, rounds off by s in the
  // middle, and climbs faster from edges that face the light, so every crest sits off centre.
  // `softs` runs from crisp to soft: outer lines follow the paper, inner ones relax into a hill.
  function hill(cov, w, h, res, softs, tilt, reach, guess, within) {
    const edge = isolines(cov, w, h, 0.5, [0, 0, w - 1, h - 1]).filter(l => l.closed);
    const band = edgeBand(edge, w, h, reach * res + 2), [wx, wy] = tilt;
    const steep = (dx, dy) => { const b = dx * wx + dy * wy; return b + Math.sqrt(b * b + 1); };
    const paper = new Float32Array(w * h).fill(-9), base = new Float32Array(w * h).fill(-9), free = [];
    for (const [i, [d, dx, dy]] of band) {
      const inside = cov[i] >= 0.5;
      paper[i] = (inside ? d : -d) / res;
      if (d < 1.6) base[i] = paper[i] * (inside ? steep(dx / (d || 1), dy / (d || 1)) : 1);
    }
    let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
    for (let i = 0; i < cov.length; i++) if (cov[i] >= 0.5) {
      const x = i % w, y = (i / w) | 0;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
      if (paper[i] === -9) paper[i] = 99;
      if (base[i] === -9) { if (!within || within[i]) free.push(i); else base[i] = 60; }
    }
    const span = Math.min(bx1 - bx0, by1 - by0), fields = [];
    let last = guess;
    for (const soft of softs) {
      const s = soft * res, v = new Float64Array(w * h).fill(1), F = base.slice();
      for (let i = 0; i < base.length; i++) if (base[i] !== -9) v[i] = Math.exp(-base[i] * res / s);
      for (const i of free) v[i] = Math.exp(-last[i] / soft);
      const t = s * s, ax = s * wx, ay = s * wy, den = 4 * t + 1;
      const rho = (4 * t / den) * Math.cos(Math.PI / span), om = 2 / (1 + Math.sqrt(1 - rho * rho));
      const E = (t + ax) / den, Wt = (t - ax) / den, S = (t + ay) / den, N = (t - ay) / den;
      let it = 0;
      for (; it < 1500; it++) {
        let worst = 0;
        for (let q = 0; q < free.length; q++) {
          const i = free[q], nv = E * v[i + 1] + Wt * v[i - 1] + S * v[i + w] + N * v[i - w], dv = nv - v[i];
          v[i] += om * dv;
          const r = Math.abs(dv) / (Math.abs(nv) + 1e-9); if (r > worst) worst = r;
        }
        if (worst < 1e-4) break;
      }
      let top = 0;
      for (const i of free) F[i] = -soft * Math.log(Math.max(1e-30, v[i]));
      for (let i = 0; i < cov.length; i++) if (cov[i] >= 0.5 && F[i] > top) top = F[i];
      fields.push({ F, top, soft, it });
      last = F;
    }
    return { paper, fields, box: [Math.max(0, bx0 - 2), Math.max(0, by0 - 2), Math.min(w - 1, bx1 + 2), Math.min(h - 1, by1 + 2)] };
  }

  // ---------------------------------------------------------------- polylines
  const lengthOf = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };

  function simplify(pts, tol) {
    const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
    const stack = [[0, pts.length - 1]];
    while (stack.length) {
      const [a, b] = stack.pop();
      if (b - a < 2) continue;
      const [ax, ay] = pts[a], ex = pts[b][0] - ax, ey = pts[b][1] - ay, len = Math.hypot(ex, ey);
      let far = -1, best = tol;
      for (let i = a + 1; i < b; i++) {
        const dx = pts[i][0] - ax, dy = pts[i][1] - ay;
        const d = len < 1e-6 ? Math.hypot(dx, dy) : Math.abs(dx * ey - dy * ex) / len;
        if (d > best) { best = d; far = i; }
      }
      if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
    }
    return pts.filter((_, i) => keep[i]);
  }

  // Close a loop so that it starts at the point nearest `from`, or `lead` units further along.
  function startAt(pts, from, lead) {
    let k = 0, best = Infinity;
    pts.forEach(([x, y], i) => { const d = (x - from[0]) ** 2 + (y - from[1]) ** 2; if (d < best) { best = d; k = i; } });
    for (let gone = 0; gone < lead;) { const a = pts[k]; k = (k + 1) % pts.length; gone += Math.hypot(pts[k][0] - a[0], pts[k][1] - a[1]); }
    const out = pts.slice(k).concat(pts.slice(0, k));
    out.push(out[0]);
    return out;
  }

  function farthestPair(cells, w) {
    let a = cells[0], b = a;
    for (let k = 0; k < 6; k++) {
      let best = -1, far = a;
      for (const c of cells) { const d = (c % w - a % w) ** 2 + (((c / w) | 0) - ((a / w) | 0)) ** 2; if (d > best) { best = d; far = c; } }
      b = a; a = far;
    }
    return [[a % w, (a / w) | 0], [b % w, (b / w) | 0]];
  }

  // ---------------------------------------------------------------- the poster's lines
  async function lines(svgText) {
    const o = SETUP;
    const host = document.createElement("div");
    host.style.cssText = "position:absolute;left:-9999px;top:0";
    host.innerHTML = svgText;
    document.body.appendChild(host);
    const svg = host.querySelector("svg");
    const vb = svg.viewBox.baseVal, shapes = leafShapes(svg);

    // Fit the whole drawing to Collage's stage, including any part outside its own viewBox.
    const mx = vb.width / 4, my = vb.height / 4, cw = Math.round(vb.width * 1.5), ch = Math.round(vb.height * 1.5), lit = new Float32Array(cw * ch);
    for (const { cov } of (await visible(svg, shapes, [vb.x - mx, vb.y - my, vb.width * 1.5, vb.height * 1.5], cw, ch, 2)).values()) for (let i = 0; i < lit.length; i++) lit[i] += cov[i];
    let l = cw, r = 0, t = ch, b = 0;
    for (let i = 0; i < lit.length; i++) if (lit[i] > 0.5) { const x = i % cw, y = (i / cw) | 0; l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
    l -= mx; r -= mx; t -= my; b -= my;
    const scale = Math.min(1, o.longest / (r - l), o.longest / (b - t));
    const view = [vb.x + (l + r) / 2 - CX / scale, vb.y + (t + b) / 2 - CY / scale, W / scale, STAGE / scale];

    const res = o.res, w = W * res, h = STAGE * res;
    const solid = a => { const m = new Uint8Array(a.length); for (let i = 0; i < a.length; i++) m[i] = a[i] >= 0.5; return m; };
    let layers = await visible(svg, shapes, view, w, h, 3), widened = 1;
    if (layers.has("accent")) {
      // A red sliver too thin to hold its lines is opened about its own long axis; both tips stay put.
      const mask = solid(layers.get("accent").cov), d = edt(mask, w, h);
      let radius = 0, main = [];
      for (const cells of components(mask, w, h)) if (cells.length > main.length) main = cells;
      for (const c of main) radius = Math.max(radius, d[c] / res);
      if (radius < o.accentRadius) {
        widened = o.accentRadius / radius;
        const [p, q] = farthestPair(main, w).map(([x, y]) => [view[0] + x / res / scale, view[1] + y / res / scale]);
        const len = Math.hypot(q[0] - p[0], q[1] - p[1]), nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len, m = widened - 1;
        const warp = [1 + m * nx * nx, m * nx * ny, m * nx * ny, 1 + m * ny * ny];
        warp.push(p[0] - warp[0] * p[0] - warp[2] * p[1], p[1] - warp[1] * p[0] - warp[3] * p[1]);
        layers = await visible(svg, shapes, view, w, h, 3, warp);
      }
    }

    // Keep a dark moat between the signal and everything else.
    const hot = layers.get("accent"), whole = new Float32Array(w * h);
    for (const { cov } of layers.values()) for (let i = 0; i < whole.length; i++) whole[i] += cov[i];
    if (hot) {
      const inv = soften(hot.cov, w, h).map(c => 1 - c), band = edgeBand(isolines(inv, w, h, 0.5, [0, 0, w - 1, h - 1]), w, h, o.moat * res + 2);
      for (const [i, [d]] of band) if (inv[i] >= 0.5) for (const L of layers.values()) if (!L.hot) L.cov[i] = Math.min(L.cov[i], clamp(d - o.moat * res + 0.5, 0, 1));
      for (let i = 0; i < inv.length; i++) if (inv[i] < 0.5) for (const L of layers.values()) if (!L.hot) L.cov[i] = 0;
    }

    const out = [], stats = [];
    const emit = (loop, from, meta, lead = 0) => {
      let pts = loop.map(([x, y]) => [(x + 0.5) / res, (y + 0.5) / res]);
      if (lengthOf(pts) < o.speck) return;
      pts = simplify(startAt(pts, from, lead), o.tolerance).map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]);
      out.push({ ...meta, len: +lengthOf(pts).toFixed(1), pts });
    };

    let face = 0;
    const tilt = [Math.cos(o.light) * o.tilt, Math.sin(o.light) * o.tilt];
    for (const L of layers.values()) {
      const cov = soften(L.cov, w, h), mask = solid(cov), d = edt(mask, w, h);
      for (const cells of components(mask, w, h)) {
        let radius = 0;
        for (const c of cells) radius = Math.max(radius, d[c] / res);
        if (radius < o.minRadius) continue;
        const only = new Float32Array(w * h);
        for (const c of cells) for (const n of [c, c - 1, c + 1, c - w, c + w, c - w - 1, c - w + 1, c + w - 1, c + w + 1]) only[n] = cov[n];
        const softs = [0.04, 0.12, 0.22, o.softness].map(k => Math.max(1.2, k * radius));
        const { paper, fields, box } = hill(only, w, h, res, softs, tilt, o.inset, d.map(x => x / res));
        const soft = fields[fields.length - 1], blend = new Float32Array(w * h), F = soft.F;
        // Every fourth line is heavier, and every crest ends on the same beat: a heavy ring, then two fine ones.
        const start = (o.inset + 0.15) * (o.tilt + Math.sqrt(1 + o.tilt * o.tilt)), heights = Float32Array.from(cells, c => F[c]).sort();
        const reach = Math.min(soft.top * o.crest, heights[Math.floor(heights.length * (1 - o.summit))]) - start;
        const run = k => (Math.pow(o.open, k) - 1) / (o.open - 1);
        const strain = k => Math.abs(Math.log(reach / run(k - 1) / o.step));
        let n = 3;
        while (strain(n + 4) < strain(n)) n += 4;
        const first = reach / run(n - 1), levels = [o.inset];
        for (let k = 1; k < n; k++) levels.push(start + first * run(k));
        let crest = cells[0];
        for (const c of cells) if (F[c] > F[crest]) crest = c;
        const from = [(crest % w + 0.5) / res, (((crest / w) | 0) + 0.5) / res];
        let ends = null;
        if (L.hot) { // draw from the tapering end: the one farther from the centre of mass
          const [p, q] = farthestPair(cells, w).map(e => [e[0] / res, e[1] / res]);
          let mx = 0, my = 0; for (const c of cells) { mx += (c % w) / res; my += ((c / w) | 0) / res; }
          mx /= cells.length; my /= cells.length;
          const far = e => Math.hypot(e[0] - mx, e[1] - my);
          ends = far(p) >= far(q) ? [p, q] : [q, p];
        }
        levels.forEach((lv, i) => {
          let G = paper;
          if (i) {
            const k = Math.min(1, (lv - levels[1]) / (o.relax * soft.top)) * (fields.length - 1), a = Math.min(fields.length - 2, k | 0), f = k - a;
            const A = fields[a].F, B = fields[a + 1].F;
            for (let n = 0; n < blend.length; n++) blend[n] = A[n] + (B[n] - A[n]) * f;
            G = blend;
          }
          for (const { pts } of isolines(G, w, h, lv, box)) emit(pts, ends ? ends[0] : from, { face, hot: L.hot ? 1 : 0, i, n: levels.length, light: L.light }, ends ? 0 : o.fan * (levels.length - 1 - i));
        });
        stats.push({ face, key: L.key, hot: L.hot, light: +L.light.toFixed(3), radius: +radius.toFixed(1), top: +soft.top.toFixed(1), levels: levels.length, crest: from.map(Math.round), ends, its: fields.map(f => f.it).join() });
        face++;
      }
    }

    // The halo is the same hill, seen from outside the whole silhouette. The sheet has no edge here.
    const pad = 80 * res, pw = w + 2 * pad, ph = h + 2 * pad, soft = soften(whole, w, h), outside = new Float32Array(pw * ph).fill(1);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) outside[(y + pad) * pw + x + pad] = 1 - soft[y * w + x];
    const away = edt(solid(outside), pw, ph), far = (o.halo[o.halo.length - 1] + 2.5 * o.haloSoftness) * res, rim = new Uint8Array(pw * ph);
    for (let i = 0; i < rim.length; i++) { const x = i % pw, y = (i / pw) | 0; rim[i] = away[i] < far && x > 1 && y > 1 && x < pw - 2 && y < ph - 2 ? 1 : 0; }
    const sky = hill(outside, pw, ph, res, [o.haloSoftness], [0, 0], 1, away.map(x => x / res), rim);
    o.halo.forEach((lv, i) => {
      for (const { pts, closed } of isolines(sky.fields[0].F, pw, ph, lv, [2, 2, pw - 3, ph - 3])) if (closed) emit(pts.map(([x, y]) => [x - pad, y - pad]), [CX, CY], { face: -1, hot: 0, i, n: o.halo.length });
    });
    // Tone runs from the darkest cool paint in the drawing to the lightest.
    const cool = stats.filter(s => !s.hot).map(s => s.light), lo = Math.min(...cool), hi = Math.max(...cool);
    for (const l of out) { l.tone = l.face < 0 || l.hot || hi - lo < 0.02 ? 1 : +((l.light - lo) / (hi - lo)).toFixed(3); delete l.light; }
    host.remove();
    const sum = a => a.reduce((s, x) => s + x, 0), red = hot ? sum(hot.cov) : 0;
    let area = 0;
    for (const { cov } of layers.values()) area += sum(cov);
    const ends = Object.fromEntries(stats.filter(s => s.ends).map(s => [s.face, s.ends]));
    return { lines: out, ends, litShare: area / (W * H * res * res), accentShare: red / area, faces: stats };
  }

  // ---------------------------------------------------------------- the painter
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - Math.cos(Math.PI * x) / 2;
  const mix = (stops, t) => {
    let k = 1;
    while (k < stops.length - 1 && stops[k][0] < t) k++;
    const [a, ca] = stops[k - 1], [b, cb] = stops[k], f = clamp((t - a) / (b - a), 0, 1);
    return "rgb(" + [1, 3, 5].map(i => Math.round(parseInt(ca.slice(i, i + 2), 16) * (1 - f) + parseInt(cb.slice(i, i + 2), 16) * f)).join(",") + ")";
  };

  // Beats of an 8 second loop, stretched to the length asked for: the still holds, lines sink from edge to crest, faces draw from
  // crest to edge one after another, and the signal draws last from its tip to its tail.
  const LOOP = 8, CLEAR = 1.55, DRAW = 2.3, SIGNAL = 4.75, DONE = 6.25;

  function painter(ctx, drawing) {
    const lines = drawing.lines.map(l => {
      const path = new Path2D();
      path.moveTo(l.pts[0][0], l.pts[0][1]);
      for (let k = 1; k < l.pts.length; k++) path.lineTo(l.pts[k][0], l.pts[k][1]);
      if (l.face < 0) return { ...l, path, width: LOOK.fine, color: LOOK.haze, alpha: LOOK.haloAlpha * Math.pow(1 - l.i / l.n, 1.3) };
      const heavy = l.i % 4 === 0, up = l.n > 1 ? l.i / (l.n - 1) : 1;
      return {
        ...l, path, up, alpha: 1,
        width: (l.hot ? LOOK.hotWeight : 1) * (heavy ? (l.i || l.hot ? LOOK.heavy : LOOK.edge) : LOOK.fine),
        color: mix(l.hot ? LOOK.red : LOOK.blue, l.hot ? up : up * (1 - LOOK.shade * (1 - l.tone))),
      };
    });

    const cool = [...new Set(lines.filter(l => l.face >= 0 && !l.hot).map(l => l.face))];
    const warm = [...new Set(lines.filter(l => l.hot).map(l => l.face))];
    const coolGap = cool.length > 1 ? Math.min(0.42, 0.9 / (cool.length - 1)) : 0;
    const coolRun = SIGNAL + 0.35 - DRAW - coolGap * (cool.length - 1);
    const warmGap = warm.length > 1 ? 0.35 / (warm.length - 1) : 0;
    const warmRun = DONE - 0.1 - SIGNAL - warmGap * (warm.length - 1);
    for (const l of lines) {
      if (l.hot) { // how far along the signal's axis this line begins and ends
        const [[ax, ay], [bx, by]] = drawing.ends[l.face], len2 = (bx - ax) ** 2 + (by - ay) ** 2;
        const along = l.pts.map(([x, y]) => ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / len2);
        l.head = Math.max(0, Math.min(...along));
        l.tail = Math.min(1, Math.max(...along));
      }
      l.turn = (l.hot ? warm : cool).indexOf(l.face);
    }

    // Reveal a stretch of a closed line. One pen runs from its start to its end; two pens leave the
    // start together, one each way round, and meet on the far side.
    function stroke(l, from, to, pens, alpha) {
      if (alpha <= 0.004 || to - from <= 0.002) return;
      ctx.globalAlpha = l.alpha * alpha;
      ctx.strokeStyle = l.color;
      ctx.lineWidth = l.width;
      const L = l.len;
      if (from <= 0 && to >= 1) ctx.setLineDash([]);
      else {
        ctx.setLineDash(pens === 2 ? [L * (to - from) / 2, L * (1 - to), L * (to - from) / 2, L * 2] : [L * (to - from), L * 2]);
        ctx.lineDashOffset = -L * from / pens;
      }
      ctx.stroke(l.path);
    }

    return phase => {
      const t = (phase % 1) * LOOP, still = t <= CLEAR || t >= DONE;
      ctx.save();
      ctx.lineCap = ctx.lineJoin = "round";
      for (const l of lines) {
        if (still) stroke(l, 0, 1, 1, 1);
        else if (l.face < 0) { // the halo is breath, not pen: it only fades
          const out = l.i / l.n;
          stroke(l, 0, 1, 1, t < DRAW + 0.4 ? 1 - ease((t - CLEAR - 0.18 * (1 - out)) / 0.55) : ease((t - 4.5 - 0.45 * out) / 0.7));
        } else if (l.hot) {
          const reach = u => clamp((u * 1.12 - 0.12 * l.up - l.head) / Math.max(0.05, l.tail - l.head), 0, 1);
          if (t < DRAW + 0.4) stroke(l, reach(ease((t - CLEAR - 0.1) / 1.1)), 1, 2, 1);
          else stroke(l, 0, reach(ease((t - SIGNAL - warmGap * l.turn) / warmRun)), 2, 1);
        } else {
          const sink = ease((t - CLEAR - 0.42 * l.up) / 0.7);
          if (sink < 1) stroke(l, 0, 1, 1, 1 - sink);
          const pen = 0.46 * coolRun;
          stroke(l, 0, ease((t - DRAW - coolGap * l.turn - (coolRun - pen) * (1 - l.up)) / pen), 1, 1);
        }
      }
      ctx.restore();
    };
  }

  window.__vyoContour = { lines, painter };
})();
