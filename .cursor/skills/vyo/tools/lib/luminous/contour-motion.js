// Browser module. Turn a drawing into contour lines once, then draw those lines at any phase
// of the loop. Playback, the still and frame-by-frame export all share the same painter.
(function () {
  "use strict";

  const W = 840, H = 1190, CX = W / 2, CY = 440;
  const RES = 2;          // cells per sheet unit
  const SPAN = 772;       // the drawing's longest side on the sheet
  const SMALL = 640;      // a drawing shorter than this is enlarged to it
  const MOAT = 3;         // dark gap kept round the red
  const RED = 30;         // a red sliver is opened until this disc fits inside it
  const FOLD = 0.36;      // how far colour steps (OKLab) where a drawing folds
  const SLIVER = 17;      // a cool piece that cannot hold this disc is too narrow for a proper hill
  const TILT = 0.55, LIGHT = Math.atan2(0.8, 0.6);
  const INSET = 1.5, STEP = 2.35, OPEN = 1.035, CREST = 0.965, SUMMIT = 0.025, RELAX = 0.7, SOFT = [0.04, 0.12, 0.22, 0.34];
  const HALO = [4, 9, 15, 22], HALO_SOFT = 14;
  const GAP = 33, HOLE = 50;   // the halo keeps out of gaps and holes that cannot hold these discs
  const SPECK = 16, FAN = 7, TOLERANCE = 0.04, MAX_CHARS = 290000;

  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;

  // ---------------------------------------------------------------- reading the drawing
  // The SVG may come from someone else's repo. Nothing reaches the page except the elements,
  // attributes and CSS properties named here, and nothing may point outside the drawing.
  const SVG = "http://www.w3.org/2000/svg", XLINK = "http://www.w3.org/1999/xlink";
  const words = text => new Set(text.trim().split(/\s+/));
  const SHAPES = "path,rect,circle,ellipse,polygon,polyline,line";
  const ELEMENTS = words(`svg g defs symbol use style ${SHAPES.replaceAll(",", " ")} linearGradient radialGradient stop
    clipPath mask pattern marker filter feBlend feColorMatrix feComponentTransfer feComposite feConvolveMatrix
    feDiffuseLighting feDisplacementMap feDistantLight feDropShadow feFlood feFuncA feFuncB feFuncG feFuncR
    feGaussianBlur feMerge feMergeNode feMorphology feOffset fePointLight feSpecularLighting feSpotLight feTile feTurbulence`);
  const PROPERTIES = words(`fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin
    stroke-miterlimit stroke-dasharray stroke-dashoffset paint-order opacity color display visibility overflow
    stop-color stop-opacity flood-color flood-opacity lighting-color clip-path clip-rule mask mask-type filter
    marker marker-start marker-mid marker-end transform transform-origin transform-box
    d x y cx cy r rx ry`);
  const ATTRIBUTES = words(`id class viewBox preserveAspectRatio width height x1 y1 x2 y2 fx fy fr points pathLength offset
    gradientUnits gradientTransform spreadMethod patternUnits patternContentUnits patternTransform
    clipPathUnits maskUnits maskContentUnits filterUnits primitiveUnits
    markerWidth markerHeight markerUnits refX refY orient
    in in2 result type mode operator values k1 k2 k3 k4 tableValues slope intercept amplitude exponent stdDeviation
    dx dy scale xChannelSelector yChannelSelector baseFrequency numOctaves seed stitchTiles radius order kernelMatrix
    divisor bias targetX targetY edgeMode preserveAlpha surfaceScale diffuseConstant specularConstant specularExponent
    azimuth elevation z pointsAtX pointsAtY pointsAtZ limitingConeAngle`);
  // Every shape is pictured with the whole drawing hidden round it, so what counts is shapes times nodes:
  // this many keep the page near a gigabyte. PATIENCE is in milliseconds, ten times what a drawing takes.
  const MAX_NODES = 6000, MAX_PICTURED = 120000, PATIENCE = 30000;
  const CROWDED = "Contour cannot hold this much detail. Draw one object with fewer, simpler shapes.";

  const local = value => !/\\|\b(url|src|image|image-set|cross-fade)\s*\(/i.test(value.replace(/url\(\s*(["']?)#[^"'()\\]*\1\s*\)/gi, ""));
  const safeStyle = style => [...style].filter(p => PROPERTIES.has(p) && local(style.getPropertyValue(p)))
    .map(p => `${p}:${style.getPropertyValue(p)}${style.getPropertyPriority(p) && " !important"}`).join(";");
  function safeSheet(text) {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(text); // never loads an @import
    return [...sheet.cssRules].filter(r => r instanceof CSSStyleRule).map(r => `${r.selectorText}{${safeStyle(r.style)}}`).join("\n");
  }

  function readDrawing(svgText) {
    const source = new DOMParser().parseFromString(svgText, "image/svg+xml");
    const root = source.documentElement;
    if (root.namespaceURI !== SVG || root.localName !== "svg") {
      throw new Error("Contour cannot read the drawing. Write it as one complete, well-formed <svg>.");
    }
    let nodes = 0;
    // A <use> becomes a group that holds a copy, so that each of its shapes can be seen on its own.
    function copy(from, within) {
      const name = from.localName;
      if (from.namespaceURI !== SVG || !ELEMENTS.has(name)) return null;
      if (++nodes > MAX_NODES) throw new Error(CROWDED);
      const to = document.createElementNS(SVG, name === "use" ? "g" : name);
      for (const { localName, namespaceURI, value } of from.attributes) {
        if (localName === "style") to.setAttribute("style", safeStyle(from.style));
        else if (localName === "href" && (!namespaceURI || namespaceURI === XLINK)) {
          if (name !== "use" && /^#/.test(value)) to.setAttribute("href", value); // one gradient may borrow from another
        } else if (!namespaceURI && (localName === "id" || localName === "class")) {
          if (!within.length || localName === "class") to.setAttribute(localName, value);
        } else if (!namespaceURI && (ATTRIBUTES.has(localName) || PROPERTIES.has(localName)) && local(value)) to.setAttribute(localName, value);
      }
      if (name === "style") { to.textContent = safeSheet(from.textContent); return to; }
      const add = child => { if (child) to.appendChild(child); return child; };
      if (name !== "use") { for (const child of from.children) add(copy(child, within)); return to; }
      const ref = (from.getAttribute("href") || from.getAttributeNS(XLINK, "href") || "").trim();
      const target = /^#./.test(ref) && source.getElementById(ref.slice(1));
      if (!target || within.includes(target) || target.contains(from)) return to;
      const num = a => parseFloat(from.getAttribute(a)) || 0;
      to.setAttribute("transform", `${to.getAttribute("transform") || ""} translate(${num("x")} ${num("y")})`);
      for (const a of ["x", "y", "width", "height"]) to.removeAttribute(a);
      let twin = add(copy(target, [...within, target]));
      if (twin && twin.localName === "symbol") {
        const frame = document.createElementNS(SVG, "svg");
        for (const { name, value } of twin.attributes) frame.setAttribute(name, value);
        frame.append(...twin.childNodes);
        twin.replaceWith(frame);
        twin = frame;
      }
      if (twin && twin.localName === "svg") for (const a of ["width", "height"]) twin.setAttribute(a, from.getAttribute(a) || twin.getAttribute(a) || "100%");
      return to;
    }
    return copy(root, []);
  }

  // Put the drawing in a shadow root, where its ids and styles cannot touch the page, inside a
  // frame measured in sheet units. Shapes are then pictured one at a time through that frame.
  function mount(svgText) {
    const svg = readDrawing(svgText), size = a => parseFloat(svg.getAttribute(a)) || 0;
    let { x, y, width, height } = svg.viewBox.baseVal || {};
    if (!(width > 0 && height > 0)) [x, y, width, height] = [0, 0, size("width") || W, size("height") || H];
    svg.setAttribute("viewBox", `${x} ${y} ${width} ${height}`);
    svg.setAttribute("preserveAspectRatio", "none");
    svg.style.overflow = "visible";
    const unit = Math.min(W / width, H / height), sheet = { w: width * unit, h: height * unit };
    const frame = document.createElementNS(SVG, "svg"), lens = document.createElementNS(SVG, "g"), host = document.createElement("div");
    host.style.cssText = `position:absolute;left:-9999px;top:0;width:${W}px;height:${H}px;contain:strict;visibility:hidden`;
    frame.setAttribute("preserveAspectRatio", "none");
    frame.append(lens);
    lens.append(svg);
    host.attachShadow({ mode: "closed" }).append(frame);
    document.body.append(host);

    const place = (left, top, scale) => {
      const at = { x: left, y: top, width: sheet.w * scale, height: sheet.h * scale };
      for (const [a, v] of Object.entries(at)) svg.setAttribute(a, v);
    };
    const look = ([left, top, w, h], pw, ph) => {
      frame.setAttribute("viewBox", `${left} ${top} ${w} ${h}`);
      frame.setAttribute("width", pw);
      frame.setAttribute("height", ph);
    };
    place(0, 0, 1);
    look([0, 0, W, H], W, H);

    const shapes = [];
    for (const el of svg.querySelectorAll(SHAPES)) {
      if (el.closest("defs,clipPath,mask,pattern,symbol,marker")) continue;
      const cs = getComputedStyle(el), stroke = cs.stroke !== "none" && parseFloat(cs.strokeWidth) || 0;
      if (cs.display === "none" || (cs.fill === "none" && !stroke)) continue;
      let box = null;
      try {
        const b = el.getBBox(), m = frame.getScreenCTM().inverse().multiply(el.getScreenCTM()), grow = stroke * (cs.strokeLinejoin === "miter" && /^p/.test(el.localName) ? Math.max(0.71, cs.strokeMiterlimit / 2) : 0.71);
        const xs = [], ys = [];
        for (const px of [b.x - grow, b.x + b.width + grow]) for (const py of [b.y - grow, b.y + b.height + grow]) {
          xs.push(m.a * px + m.c * py + m.e);
          ys.push(m.b * px + m.d * py + m.f);
        }
        box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
      } catch { continue; } // a shape that is not laid out is not seen
      if (!box.every(Number.isFinite)) continue;
      let free = [cs.markerStart, cs.markerMid, cs.markerEnd].some(m => m !== "none");
      for (let up = el; up !== frame; up = up.parentNode) free ||= getComputedStyle(up).filter !== "none";
      shapes.push({ el, box, free });
    }
    for (const { el } of shapes) { el.hush = el.style.visibility; el.style.setProperty("visibility", "hidden", "important"); }

    const start = performance.now(), hurry = () => { if (performance.now() - start > PATIENCE) throw new Error(CROWDED); };
    // A picture of one shape in its real paint, with every group effect around it, on nothing.
    async function picture({ el }, box, pw, ph, warp) {
      hurry();
      if (el.hush) el.style.setProperty("visibility", el.hush); else el.style.removeProperty("visibility");
      if (warp) lens.setAttribute("transform", `matrix(${warp.join(" ")})`);
      look(box, pw, ph);
      const text = new XMLSerializer().serializeToString(frame);
      el.style.setProperty("visibility", "hidden", "important");
      lens.removeAttribute("transform");
      const img = new Image();
      img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(text);
      await img.decode();
      return img;
    }
    return { shapes, nodes: svg.querySelectorAll("*").length, sheet, place, hurry, picture, remove: () => host.remove() };
  }

  // ---------------------------------------------------------------- what the eye sees
  function moveBox([x0, y0, x1, y1], [a, b, c, d, e, f]) {
    const xs = [], ys = [];
    for (const x of [x0, x1]) for (const y of [y0, y1]) { xs.push(a * x + c * y + e); ys.push(b * x + d * y + f); }
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }

  // The inner loops of `see`, one row at a time.
  function own(data, i, end, owner, o, id, hole) {
    let first = -1, last = -1;
    for (; i < end; i++, o++) {
      const p = data[i];
      if (p < 0x7f000000) continue;
      owner[o] = p & 0xf0f0f0 ? id : hole;
      if (first < 0) first = i;
      last = i;
    }
    return [first, last];
  }
  function tint(data, i, fine, color, c, end) {
    for (; c < end; c += 3, i += fine) {
      const p = data[i], a = (p >>> 24) / 255;
      if (a === 0) continue;
      color[c] += ((p & 255) - color[c]) * a;
      color[c + 1] += (((p >>> 8) & 255) - color[c + 1]) * a;
      color[c + 2] += (((p >>> 16) & 255) - color[c + 2]) * a;
    }
  }
  function add(s, cell, samples) {
    if (s.size === s.cells.length) {
      const cells = new Int32Array(2 * s.size), fill = new Uint8Array(2 * s.size);
      cells.set(s.cells); fill.set(s.fill);
      s.cells = cells; s.fill = fill;
    }
    s.cells[s.size] = cell;
    s.fill[s.size++] = samples;
  }
  function tally(owner, w, y, fine, shapes, color) {
    const row = y * w * fine * fine, wide = w * fine, mid = fine >> 1;
    for (let x = 0; x < w; x++) {
      const o = row + x * fine, first = owner[o], cell = y * w + x;
      let same = 1;
      for (let j = 0, q = o; j < fine; j++, q += wide) for (let i = 0; i < fine; i++) if (owner[q + i] !== first) same = 0;
      if (same) {
        if (first >= 0) add(shapes[first], cell, fine * fine);
        else if (first < -1) shapes[-2 - first].seen = true;
      } else {
        for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
          const k = owner[o + j * wide + i], s = shapes[k < -1 ? -2 - k : k];
          if (k < -1) s.seen = true;
          else if (k >= 0) { if (s.size && s.cells[s.size - 1] === cell) s.fill[s.size - 1]++; else add(s, cell, 1); }
        }
      }
      const k = owner[o + mid * wide + mid];
      if (k < 0) continue;
      const { sum } = shapes[k], c = 3 * cell;
      sum[0] += color[c]; sum[1] += color[c + 1]; sum[2] += color[c + 2]; sum[3]++;
    }
  }

  // Paint the shapes in order on a grid of `w` x `h` cells whose first cell starts at [left, top].
  // Each cell is sampled `fine` x `fine` times, so a shared edge lands in the same place from both
  // sides. A sample belongs to the topmost shape that is at least half opaque there; near-black
  // paint, and paint that covers the whole sheet, belongs to nothing. Leaves in every shape `cells`
  // and `fill`, the cells it shows in and its samples in each, and `rgb`, its colour as seen. Only
  // one shape is pictured at a time: what this holds grows with the sheet, not with the shapes.
  async function see(drawing, shapes, { left, top, w, h, cell }, fine, warp) {
    const BAND = 96, color = new Uint8ClampedArray(w * h * 3), rough = !shapes.some(s => s.spans), mid = fine >> 1;
    const owner = new Int16Array(w * h * fine * fine).fill(-1), pen = new OffscreenCanvas(w * fine, BAND * fine).getContext("2d", { willReadFrequently: true });
    for (let k = 0; k < shapes.length; k++) {
      const s = shapes[k], bent = warp && warp.shapes.has(s), box = bent ? moveBox(s.box, warp.matrix) : s.box;
      Object.assign(s, { size: 0, cells: new Int32Array(64), fill: new Uint8Array(64), sum: [0, 0, 0, 0], seen: false });
      const left0 = clamp(Math.floor((box[0] - left) / cell) - 1, 0, w), right0 = clamp(Math.ceil((box[2] - left) / cell) + 1, left0, w);
      const top0 = clamp(Math.floor((box[1] - top) / cell) - 1, 0, h), foot0 = clamp(Math.ceil((box[3] - top) / cell) + 1, top0, h);
      if (right0 === left0 || foot0 === top0) continue;
      const img = await drawing.picture(s, [left + left0 * cell, top + top0 * cell, (right0 - left0) * cell, (foot0 - top0) * cell], (right0 - left0) * fine, (foot0 - top0) * fine, bent && warp.matrix);
      const known = !bent && s.spans, spans = rough && Array.from({ length: foot0 - top0 }, () => [Infinity, -Infinity]);
      for (let from = top0, to; from < foot0; from = to) {
        to = Math.min(from - from % BAND + BAND, foot0);
        let x0 = left0, x1 = right0;
        if (known) { // the rough look already knows which columns of these rows the shape is in
          const rows = known.filter(r => r.y1 >= top + from * cell && r.y0 <= top + to * cell);
          x0 = Math.max(x0, Math.floor((Math.min(...rows.map(r => r.x0)) - left) / cell) - 1);
          x1 = Math.min(x1, Math.ceil((Math.max(...rows.map(r => r.x1)) - left) / cell) + 1);
        }
        if (x0 >= x1) continue;
        const pw = (x1 - x0) * fine, ph = (to - from) * fine, hole = -2 - k;
        pen.clearRect(0, 0, pw, ph);
        pen.drawImage(img, (left0 - x0) * fine, (top0 - from) * fine);
        const data = new Uint32Array(pen.getImageData(0, 0, pw, ph).data.buffer);
        for (let j = 0; j < ph; j++) {
          const [first, last] = own(data, j * pw, (j + 1) * pw, owner, (from * fine + j) * w * fine + x0 * fine, s.ground ? hole : k, hole);
          if (!rough || first < 0) continue;
          const row = spans[from + ((j / fine) | 0) - top0];
          row[0] = Math.min(row[0], x0 + (first - j * pw) / fine);
          row[1] = Math.max(row[1], x0 + (last + 1 - j * pw) / fine);
        }
        for (let cy = from; cy < to; cy++) tint(data, ((cy - from) * fine + mid) * pw + mid, fine, color, 3 * (cy * w + x0), 3 * (cy * w + x1));
        data.buffer.transfer?.(0); // free the pixels now: left to the collector, a hundred shapes pile up a gigabyte
      }
      if (!rough) continue;
      s.spans = spans.map(([x0, x1], i) => ({ x0: left + (x0 - 1) * cell, x1: left + (x1 + 1) * cell, y0: top + (top0 + i - 1) * cell, y1: top + (top0 + i + 2) * cell })).filter(r => r.x1 > r.x0);
      if (!s.spans.length) s.spans = null;
    }
    for (let y = 0; y < h; y++) tally(owner, w, y, fine, shapes, color);
    for (const s of shapes) {
      s.cells = s.cells.slice(0, s.size);
      s.fill = s.fill.slice(0, s.size);
      s.seen ||= s.size > 0;
      s.rgb = s.sum.slice(0, 3).map(v => v / Math.max(1, s.sum[3]) / 255);
    }
    return color;
  }

  // ---------------------------------------------------------------- raster helpers
  function where(a, test) {
    const mask = new Uint8Array(a.length);
    for (let i = 0; i < a.length; i++) if (test(a[i], i)) mask[i] = 1;
    return mask;
  }
  function solid(cov) {
    const mask = new Uint8Array(cov.length);
    for (let i = 0; i < cov.length; i++) if (cov[i] >= 0.5) mask[i] = 1;
    return mask;
  }

  // For every inside cell, the nearest outside cell and the distance to it.
  function nearestOutside(inside, w, h) {
    const down = new Int32Array(w * h), near = new Int32Array(w * h), dist = new Float32Array(w * h);
    let radius = 0;
    const FAR = 1e6, v = new Int32Array(w), z = new Float64Array(w + 1), g = new Float64Array(w);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) down[i] = !inside[i] ? y : y ? down[i - w] : -FAR;
    for (let y = h - 2, i = down.length - w - 1; y >= 0; y--) for (let x = 0; x < w; x++, i--) if (down[i + w] - y < y - down[i]) down[i] = down[i + w];
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let x0 = 0, x1 = w - 1, k = 0;
      while (x0 < w && !inside[row + x0]) x0++;
      if (x0 === w) continue;
      while (!inside[row + x1]) x1--;
      x0 = Math.max(0, x0 - 1); x1 = Math.min(w - 1, x1 + 1); // cells further out are never nearer
      for (let x = x0; x <= x1; x++) g[x] = (down[row + x] - y) ** 2;
      v[0] = x0; z[0] = -Infinity; z[1] = Infinity;
      for (let q = x0 + 1; q <= x1; q++) {
        let s;
        do { s = (g[q] + q * q - g[v[k]] - v[k] * v[k]) / (2 * (q - v[k])); } while (s <= z[k] && --k >= 0);
        v[++k] = q; z[k] = s; z[k + 1] = Infinity;
      }
      k = 0;
      for (let x = x0; x <= x1; x++) {
        while (z[k + 1] < x) k++;
        near[row + x] = down[row + v[k]] * w + v[k];
        const d = dist[row + x] = Math.sqrt((x - v[k]) ** 2 + g[v[k]]);
        if (d > radius) radius = d;
      }
    }
    return { near, dist, radius };
  }

  function components(mask, w, h) {
    const seen = new Uint8Array(w * h), stack = new Int32Array(w * h), list = [];
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i] || seen[i]) continue;
      let head = 0, tail = 0;
      stack[tail++] = i; seen[i] = 1;
      while (head < tail) {
        const c = stack[head++], x = c % w;
        if (x > 0 && mask[c - 1] && !seen[c - 1]) { seen[c - 1] = 1; stack[tail++] = c - 1; }
        if (x < w - 1 && mask[c + 1] && !seen[c + 1]) { seen[c + 1] = 1; stack[tail++] = c + 1; }
        if (c >= w && mask[c - w] && !seen[c - w]) { seen[c - w] = 1; stack[tail++] = c - w; }
        if (c + w < mask.length && mask[c + w] && !seen[c + w]) { seen[c + w] = 1; stack[tail++] = c + w; }
      }
      list.push(stack.slice(0, tail));
    }
    return list;
  }

  // One [1 2 1] pass each way: hides the pixel grid in antialiased edges. The border must be blank.
  function soften(a, w) {
    const b = a.slice();
    for (let i = w + 1; i < a.length - w - 1; i++) {
      const cross = a[i - 1] + a[i + 1] + a[i - w] + a[i + w], corners = a[i - w - 1] + a[i - w + 1] + a[i + w - 1] + a[i + w + 1];
      b[i] = (4 * a[i] + 2 * cross + corners) / 16;
    }
    return b;
  }

  // The cells whose square of four corners is partly in and partly out.
  function border(inside, w, h) {
    const cells = [];
    for (let i = 0; i < w * (h - 1); i++) {
      const sum = inside[i] + inside[i + 1] + inside[i + w] + inside[i + w + 1];
      if (sum && sum < 4) cells.push(i);
    }
    return cells;
  }

  // Marching squares over the given cells, joining its segments into closed loops (cell coordinates).
  function isolines(F, w, level, cells) {
    const next = new Map(), pos = new Map();
    // Edge ids: horizontal edge at cell i -> 2i, vertical -> 2i+1. Segments keep the high side on the left.
    const H = i => { const k = 2 * i; if (!pos.has(k)) pos.set(k, [i % w + (level - F[i]) / (F[i + 1] - F[i]), (i / w) | 0]); return k; };
    const V = i => { const k = 2 * i + 1; if (!pos.has(k)) pos.set(k, [i % w, ((i / w) | 0) + (level - F[i]) / (F[i + w] - F[i])]); return k; };
    for (const i of cells) {
      const code = (F[i] >= level ? 8 : 0) | (F[i + 1] >= level ? 4 : 0) | (F[i + w + 1] >= level ? 2 : 0) | (F[i + w] >= level ? 1 : 0);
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

  // Exact distance to the edge polyline, and the way back to it, for the cells beside it.
  function edgeBand(loops, w, h, reach) {
    const dist = new Float32Array(w * h).fill(Infinity), dx = new Float32Array(w * h), dy = new Float32Array(w * h);
    for (const { pts } of loops) for (let k = 0; k < pts.length; k++) {
      const [ax, ay] = pts[k], [bx, by] = pts[(k + 1) % pts.length];
      const ex = bx - ax, ey = by - ay, len2 = ex * ex + ey * ey || 1e-9;
      const y1 = Math.min(h - 1, Math.max(ay, by) + reach), x0 = Math.max(0, Math.ceil(Math.min(ax, bx) - reach)), x1 = Math.min(w - 1, Math.max(ax, bx) + reach);
      for (let y = Math.max(0, Math.ceil(Math.min(ay, by) - reach)); y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const t = clamp(((x - ax) * ex + (y - ay) * ey) / len2, 0, 1), ox = x - ax - t * ex, oy = y - ay - t * ey;
        const d = Math.sqrt(ox * ox + oy * oy), i = y * w + x;
        if (d < reach && d < dist[i]) { dist[i] = d; dx[i] = ox; dy[i] = oy; }
      }
    }
    return { dist, dx, dy };
  }

  // A smoothed, tilted distance from the edge. v solves s^2 lap(v) + 2 b s (w . grad v) = v with v = 1
  // on the edge; -s log v is then exactly the distance beside a straight edge, rounds off by s in the
  // middle, and climbs faster from edges that face the light, so every crest sits off centre.
  // `softs` runs from crisp to soft: outer lines follow the paper, inner ones relax into a hill.
  // Each is solved on coarse grids first; the fine grid then only has to correct the detail.
  function hill({ cov, w, h, inside, near, dist }, res, step, softs, [wx, wy], within) {
    const REACH = 5, steep = b => b + Math.sqrt(b * b + 1), n = w * h;
    let bx0 = w, by0 = h, bx1 = 0, by1 = 0;
    for (let i = 0; i < n; i++) if (inside[i]) {
      const x = i % w, y = (i / w) | 0;
      if (x < bx0) bx0 = x; if (x > bx1) bx1 = x; if (y < by0) by0 = y; if (y > by1) by1 = y;
    }
    const band = edgeBand(isolines(cov, w, 0.5, border(inside, w, h)).filter(l => l.closed), w, h, REACH);
    // `paper` is the plain signed distance in sheet units and `rise` the tilted one.
    const paper = new Float32Array(n), rise = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const at = band.dist[i] < Infinity;
      if (!at && !inside[i]) { paper[i] = rise[i] = -9; continue; }
      const sign = inside[i] ? 1 : -1, d = at ? band.dist[i] : dist[i] - 0.5;
      const dx = at ? band.dx[i] : i % w - near[i] % w, dy = at ? band.dy[i] : ((i / w) | 0) - ((near[i] / w) | 0);
      paper[i] = sign * d / res;
      rise[i] = paper[i] * steep(sign * (dx * wx + dy * wy) / (Math.sqrt(dx * dx + dy * dy) || 1));
    }
    const grids = [];
    for (const p of [4, 2, 1].filter(p => p >= step)) {
      const gw = Math.floor((w - 1) / p) + 1, gh = Math.floor((h - 1) / p) + 1, F = p === step ? null : new Float32Array(gw * gh), free = [], used = new Uint8Array(gw * gh);
      for (let j = gw; j < gw * (gh - 1); j++) {
        const x = j % gw, i = (((j / gw) | 0) * w + x) * p;
        if (paper[i] * res < Math.max(1.6, 0.7 * p) || !x || x === gw - 1 || (within && !within[i])) continue;
        free.push(j);
        used[j] = used[j - 1] = used[j + 1] = used[j - gw] = used[j + gw] = 1;
      }
      grids.push({ p, gw, gh, F, used, free: Int32Array.from(free), v: new Float64Array(gw * gh), span: Math.max(3, Math.min(bx1 - bx0, by1 - by0) / p) });
    }
    const fields = [];
    let last = null;
    for (const soft of softs) {
      let below = null, F;
      for (const { p, gw, gh, F: own, free, used, v, span } of grids) {
        const s = soft * res / p;
        if (p > step && s < 1.5) continue;
        F = own || new Float32Array(gw * gh);
        for (let j = 0; j < F.length; j++) {
          const i = (((j / gw) | 0) * w + j % gw) * p;
          F[j] = within && inside[i] && !within[i] ? 60 : rise[i];
        }
        for (let q = 0; q < free.length; q++) {
          const j = free[q], x = j % gw, y = (j / gw) | 0;
          if (!below) { F[j] = last ? last.F[(y * last.gw + x) * p / step] : rise[(y * w + x) * p]; continue; }
          const bx = x >> 1, by = y >> 1, fx = (x & 1) / 2, fy = (y & 1) / 2, G = below.F, b = by * below.gw + bx;
          F[j] = (G[b] * (1 - fx) + G[b + (x & 1)] * fx) * (1 - fy) + (G[b + (y & 1) * below.gw] * (1 - fx) + G[b + (y & 1) * below.gw + (x & 1)] * fx) * fy;
        }
        for (let j = 0; j < v.length; j++) if (used[j]) v[j] = Math.exp(-F[j] / soft);
        const t = s * s, ax = s * wx, ay = s * wy, den = 4 * t + 1;
        const rho = (4 * t / den) * Math.cos(Math.PI / span), om = below ? 1.5 : 2 / (1 + Math.sqrt(1 - rho * rho));
        const E = (t + ax) / den, Wt = (t - ax) / den, S = (t + ay) / den, N = (t - ay) / den;
        let it = 0;
        for (let moving = true; moving && it < (below ? 10 : 1500); it++) {
          moving = false;
          for (let q = 0; q < free.length; q++) {
            const j = free[it & 1 ? free.length - 1 - q : q], nv = E * v[j + 1] + Wt * v[j - 1] + S * v[j + gw] + N * v[j - gw], dv = nv - v[j];
            v[j] += om * dv;
            if (dv * dv > 1e-8 * nv * nv) moving = true;
          }
        }
        for (let q = 0; q < free.length; q++) F[free[q]] = -soft * Math.log(Math.max(1e-30, v[free[q]]));
        below = { F, gw };
      }
      let top = 0;
      for (let j = 0; j < F.length; j++) if (F[j] > top) top = F[j];
      fields.push({ F, top });
      last = below;
    }
    const { gw, gh } = grids[grids.length - 1];
    return { paper, fields, w: gw, h: gh };
  }
  // ---------------------------------------------------------------- polylines
  const lengthOf = p => { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; };

  function farthest(pts, a, b, best) {
    const [ax, ay] = pts[a], ex = pts[b][0] - ax, ey = pts[b][1] - ay, len = Math.hypot(ex, ey);
    let far = -1;
    for (let i = a + 1; i < b; i++) {
      const dx = pts[i][0] - ax, dy = pts[i][1] - ay, d = len < 1e-6 ? Math.sqrt(dx * dx + dy * dy) : Math.abs(dx * ey - dy * ex) / len;
      if (d > best) { best = d; far = i; }
    }
    return far;
  }

  function simplify(pts, tolerance) {
    const keep = new Uint8Array(pts.length), stack = [[0, pts.length - 1]];
    keep[0] = keep[pts.length - 1] = 1;
    while (stack.length) {
      const [a, b] = stack.pop(), far = b - a < 2 ? -1 : farthest(pts, a, b, tolerance);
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

  // ---------------------------------------------------------------- faces
  // A face is one hill: what it covers, on a grid of its own with room round it to solve in.
  const PAD = 12;
  const blank = (x, y, w, h) => ({ x, y, w, h, cov: new Float32Array(w * h), size: 0, rgb: [0, 0, 0] });

  function cut(cells, cov, w, dx, dy) {
    let x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    for (const c of cells) {
      const x = c % w, y = (c / w) | 0;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    const face = blank(x0 + dx - PAD, y0 + dy - PAD, x1 - x0 + 1 + 2 * PAD, y1 - y0 + 1 + 2 * PAD), h = cov.length / w;
    for (const c of cells) {
      const cx = c % w, cy = (c / w) | 0, edge = cov[c - 1] >= 0.5 && cov[c + 1] >= 0.5 && cov[c - w] >= 0.5 && cov[c + w] >= 0.5 ? 0 : 1;
      for (let y = cy - edge; y <= cy + edge; y++) for (let x = cx - edge; x <= cx + edge; x++) {
        if (x >= 0 && y >= 0 && x < w && y < h) face.cov[(y - y0 + PAD) * face.w + x - x0 + PAD] = cov[y * w + x];
      }
    }
    face.size = cells.length;
    face.single = true; // one unbroken piece
    return face;
  }

  // Faces wait their turn with their grids open while there is room, and packed to the cells they cover
  // when there is not, so many large thin shapes cost no more than the sheet they share.
  const OPEN_CELLS = 4e6;
  function pack(face) {
    let n = 0;
    for (const v of face.cov) if (v) n++;
    const cells = new Int32Array(n), fill = new Float32Array(n);
    for (let i = 0, k = 0; i < face.cov.length; i++) if (face.cov[i]) { cells[k] = i; fill[k++] = face.cov[i]; }
    Object.assign(face, { packed: { cells, fill }, cov: null, inside: null, near: null, dist: null });
  }
  function unpack(face) {
    if (face.cov) return face;
    face.cov = new Float32Array(face.w * face.h);
    face.packed.cells.forEach((c, i) => { face.cov[c] = face.packed.fill[i]; });
    face.packed = null;
    return face;
  }

  function pour(to, from) {
    for (let y = 0, i = 0; y < from.h; y++) for (let x = 0, o = (from.y + y - to.y) * to.w + from.x - to.x; x < from.w; x++, i++, o++) {
      if (from.cov[i]) to.cov[o] = Math.min(1, to.cov[o] + from.cov[i]);
    }
    to.size += from.size;
    for (let n = 0; n < 3; n++) to.rgb[n] += from.rgb[n];
    return to;
  }

  // Where a face is solid, and how far each of its cells lies from its edge.
  function measure(face) {
    face.inside = solid(face.cov);
    Object.assign(face, nearestOutside(face.inside, face.w, face.h));
    return face;
  }

  function oklab([r, g, b]) {
    const [R, G, B] = [r, g, b].map(c => c <= 10 ? c / 3294.6 : ((c / 255 + 0.055) / 1.055) ** 2.4);
    const l = Math.cbrt(0.4122 * R + 0.5363 * G + 0.0514 * B), m = Math.cbrt(0.2119 * R + 0.6807 * G + 0.1074 * B), s = Math.cbrt(0.0883 * R + 0.2817 * G + 0.63 * B);
    return [0.2105 * l + 0.7936 * m - 0.0041 * s, 1.978 * l - 2.4286 * m + 0.4506 * s, 0.0259 * l + 0.7828 * m - 0.8087 * s];
  }

  // The cool faces of the picture. The rule: two cool faces are one hill when the colour steps between
  // them by less than half what it does at a fold and the outline runs straight on past every end of
  // their seam, and a cool strip too narrow for a hill joins the neighbour along its longest edge.
  function coolFaces(shapes, full, room, color, w, h, hurry) {
    const faces = [], labels = new Int16Array(w * h);
    let open = 0;
    const at = id => unpack(faces[id - 1]);
    const rest = id => {
      const face = faces[id - 1];
      if (face && (open += face.w * face.h) > OPEN_CELLS) pack(face);
    };
    for (const s of shapes) {
      hurry();
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (const c of s.cells) {
        const x = c % w, y = (c / w) | 0;
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      x0 -= 2; y0 -= 2;
      const sw = x1 + 3 - x0, sh = y1 + 3 - y0, sharp = new Float32Array(sw * sh);
      for (let i = 0; i < s.size; i++) sharp[(((s.cells[i] / w) | 0) - y0) * sw + s.cells[i] % w - x0] = Math.min(s.fill[i] / full, room[s.cells[i]]);
      const cov = soften(sharp, sw);
      for (const cells of components(solid(cov), sw, sh)) {
        if (cells.length < 6) continue;
        const face = cut(cells, cov, sw, x0, y0);
        faces.push(face);
        for (const c of cells) {
          const o = (y0 + ((c / sw) | 0)) * w + x0 + c % sw;
          labels[o] = faces.length;
          for (let n = 0; n < 3; n++) face.rgb[n] += color[3 * o + n];
        }
        rest(faces.length);
      }
    }
    function join(a, b) {
      hurry();
      const A = at(a), B = at(b), x = Math.min(A.x, B.x), y = Math.min(A.y, B.y);
      const both = blank(x, y, Math.max(A.x + A.w, B.x + B.w) - x, Math.max(A.y + A.h, B.y + B.h) - y);
      faces[a - 1] = pour(pour(both, A), B);
      faces[b - 1] = null;
      for (let i = B.y; i < B.y + B.h; i++) for (let j = Math.max(0, B.x); j < Math.min(w, B.x + B.w); j++) if (labels[i * w + j] === b) labels[i * w + j] = a;
      rest(a);
    }

    // One surface under two paints: the colour is read a few cells back from the seam, clear of the blur.
    const seams = new Map(), apart = 6;
    for (const step of [1, w]) for (let i = w; i < labels.length - w; i++) {
      const a = labels[i], b = labels[i + step];
      if (!a || !b || a === b) continue;
      const key = Math.min(a, b) * 65536 + Math.max(a, b);
      if (!seams.has(key)) seams.set(key, { cells: [], steps: [] });
      const seam = seams.get(key);
      seam.cells.push(i);
      let k = apart;
      while (k && (labels[i - k * step] !== a || labels[i + (k + 1) * step] !== b)) k--;
      const [p, q] = [i - k * step, i + (k + 1) * step].map(c => oklab(color.subarray(3 * c, 3 * c + 3)));
      seam.steps.push(Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]));
    }
    // How much of a small disc at the end of the seam the two faces fill: half, where the outline is straight.
    function straightOn(cells, a, b) {
      const own = new Set(cells), ends = new Set(), ours = i => labels[i] === a || labels[i] === b;
      const near = (i, r) => { const out = []; for (let y = -r; y <= r; y++) for (let x = -r; x <= r; x++) out.push(i + y * w + x); return out; };
      const chains = set => {
        const list = [], left = new Set(set);
        for (const first of left) {
          const chain = [first];
          left.delete(first);
          for (const c of chain) for (const n of near(c, 2)) if (left.delete(n)) chain.push(n);
          list.push(chain);
        }
        return list;
      };
      for (const chain of chains(own)) {
        const edge = chain.filter(c => near(c, 2).some(n => !ours(n)));
        for (const c of edge) ends.add(c);
      }
      return chains(ends).every(end => {
        let full = 0, all = 0;
        for (const c of end) for (let y = -20; y <= 20; y += 2) for (let x = -20; x <= 20; x += 2) {
          if (x * x + y * y > 400) continue;
          all++;
          if (ours(c + y * w + x)) full++;
        }
        return Math.abs(full / all - 0.5) < 0.1;
      });
    }
    const now = faces.map((_, i) => i + 1), root = id => now[id - 1] === id ? id : root(now[id - 1]), same = [];
    for (const [key, { cells, steps }] of seams) {
      const a = Math.floor(key / 65536), b = key % 65536, step = steps.sort((p, q) => p - q)[steps.length >> 1];
      if (step < 0.03 || (step < FOLD / 2 && straightOn(cells, a, b))) same.push([a, b]);
    }
    for (const [p, q] of same) {
      const a = Math.min(root(p), root(q)), b = Math.max(root(p), root(q));
      if (a !== b) { join(a, b); now[b - 1] = a; }
    }

    // Strips. `edges` counts how far a set of cells runs along each neighbour.
    const edges = (cells, own) => {
      const along = new Map();
      for (const c of cells) for (const n of [c - 1, c + 1, c - w, c + w]) {
        const id = labels[n];
        if (id && !own(n)) along.set(id, (along.get(id) || 0) + 1);
      }
      return along;
    };
    const longest = along => [...along].reduce((best, e) => e[1] > best[1] ? e : best, [0, 0]);
    const cellsOf = (face, mask) => {
      const out = [];
      for (let i = 0; i < mask.length; i++) if (mask[i]) out.push((face.y + ((i / face.w) | 0)) * w + face.x + i % face.w);
      return out;
    };
    const touching = new Set([...seams.keys()].flatMap(key => [root(Math.floor(key / 65536)), root(key % 65536)]).filter((id, i, all) => all[i ^ 1] !== id));
    function trim(id) {
      const face = at(id), { inside: mask, dist, radius } = measure(face), least = SLIVER * RES;
      if (radius < least) {
        const [to] = face.size > 12 * radius * radius ? longest(edges(cellsOf(face, mask), n => labels[n] === id)) : [0];
        if (to) join(to, id);
        return;
      }
      // What a disc that size cannot reach from inside is either a tapering corner or a strip.
      const { dist: gap } = nearestOutside(where(dist, d => d < least), face.w, face.h);
      for (const cells of components(where(gap, (d, i) => mask[i] && d > least + 1), face.w, face.h)) {
        if (cells.length < least * least) continue;
        const inside = new Set(cells), onSheet = cells.reduce((s, c) => s.add((face.y + ((c / face.w) | 0)) * w + face.x + c % face.w), new Set());
        const along = edges(onSheet, n => onSheet.has(n)), mouth = along.get(id) || 0;
        along.delete(id);
        const [to, length] = longest(along);
        // Walk away from the mouth: a strip is still wide at its far end, a corner has run out.
        let front = cells.filter(c => [c - 1, c + 1, c - face.w, c + face.w].some(n => mask[n] && !inside.has(n)));
        const widths = [];
        for (const c of front) inside.delete(c);
        while (front.length) {
          widths.push(front.length);
          const next = [];
          for (const c of front) for (const n of [c - 1, c + 1, c - face.w, c + face.w]) if (inside.delete(n)) next.push(n);
          front = next;
        }
        const mean = a => a.reduce((s, x) => s + x, 0) / a.length, far = mean(widths.slice(Math.floor(widths.length * 0.8)));
        if (length <= mouth || widths.length < 2 * least || far < 0.5 * mean(widths)) continue;
        const strip = cut(cells, face.cov, face.w, face.x, face.y);
        for (let y = 0, i = 0; y < strip.h; y++) for (let x = 0; x < strip.w; x++, i++) {
          if (!strip.cov[i]) continue;
          const o = (strip.y + y - face.y) * face.w + strip.x + x - face.x, part = clamp(gap[o] - least - 0.5, 0, 1);
          strip.cov[i] = face.cov[o] * part;
          face.cov[o] -= strip.cov[i];
        }
        for (let n = 0; n < 3; n++) strip.rgb[n] = face.rgb[n] * strip.size / face.size;
        for (let n = 0; n < 3; n++) face.rgb[n] -= strip.rgb[n];
        face.size -= strip.size;
        face.single = false;
        faces.push(strip);
        for (const c of onSheet) labels[c] = faces.length;
        join(to, faces.length);
      }
    }
    for (const id of touching) {
      hurry();
      trim(id);
      rest(id);
    }
    return faces.filter(Boolean);
  }

  // ---------------------------------------------------------------- lines
  // The height that only the top few percent of a face rise above.
  function summit(own, F, top) {
    const bins = new Uint32Array(4097);
    for (const c of own) bins[Math.max(0, Math.floor(F[c] / top * 4096))]++;
    let k = 4096;
    for (let above = bins[k]; above < own.length * SUMMIT; above += bins[k]) k--;
    return k / 4096 * top;
  }

  const EMPTY = "Contour needs a visible subject. Draw a light object on black.";

  async function trace(drawing) {
    // Paint that covers the whole sheet is the ground, whatever its colour.
    const { sheet } = drawing;
    let shapes = drawing.shapes, light = null;
    if (shapes.length * drawing.nodes > MAX_PICTURED) throw new Error(CROWDED);
    for (const s of shapes) {
      const [x0, y0, x1, y1] = s.box;
      if (x0 > 1 || y0 > 1 || x1 < sheet.w - 1 || y1 < sheet.h - 1) continue;
      const pen = new OffscreenCanvas(64, 64).getContext("2d");
      pen.drawImage(await drawing.picture(s, [0, 0, sheet.w, sheet.h], 64, 64), 0, 0);
      const data = pen.getImageData(0, 0, 64, 64).data, sum = [0, 0, 0];
      let full = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] >= 127) { full++; for (let n = 0; n < 3; n++) sum[n] += data[i + n]; }
      if (full < 0.99 * 64 * 64) continue;
      s.ground = true;
      light = sum.map(v => v / full / 255);
    }

    // A ground can be left out, unless it was painted over something and hides it.
    shapes = shapes.filter((s, i) => !s.ground || shapes.slice(0, i).some(under => !under.ground));

    // A rough look finds what is seen and where, including anything outside the drawing's own frame.
    const loose = s => s.free ? [s.box[0] - 200, s.box[1] - 200, s.box[2] + 200, s.box[3] + 200] : s.box;
    for (const s of shapes) s.box = loose(s);
    const drawn = shapes.filter(s => !s.ground);
    const low = n => Math.min(...drawn.map(s => s.box[n])), high = n => Math.max(...drawn.map(s => s.box[n]));
    const extent = Math.max(high(2) - low(0), high(3) - low(1));
    if (!(extent > 0.01)) throw new Error(EMPTY);
    const cell = extent < 400 ? 1 / Math.ceil(400 / extent) : Math.max(1, Math.ceil(extent / 2400));
    // Half a cell up, so a drawing whose top edge falls between two rows still lands on whole sheet units.
    const rough = { left: Math.floor(low(0) / cell) * cell, top: (Math.floor(low(1) / cell) - 0.5) * cell, cell };
    rough.w = Math.ceil((high(2) - rough.left) / cell) + 1;
    rough.h = Math.ceil((high(3) - rough.top) / cell) + 1;
    await see(drawing, shapes, rough, 2);
    if (light && Math.max(...light) > 0.06) { // on a light ground, paint of the same colour is a hole too
      const holes = drawn.filter(s => s.sum[3] && Math.hypot(...s.rgb.map((v, n) => v - light[n])) < 0.06);
      for (const s of holes) s.ground = true;
      if (holes.length) await see(drawing, shapes, rough, 2);
    }
    shapes = shapes.filter(s => s.seen); // what others hide needs no closer look
    // What a list of shapes covers of every cell.
    const spread = (list, { w, h }, samples) => {
      const cov = new Float32Array(w * h);
      for (const { cells, fill } of list) for (let i = 0; i < cells.length; i++) cov[cells[i]] += fill[i] / samples;
      return cov;
    };
    const seen = spread(shapes, rough, 4);
    let l = Infinity, r = 0, t = Infinity, b = 0;
    for (let i = 0; i < seen.length; i++) if (seen[i] > 0.5) { const x = i % rough.w, y = (i / rough.w) | 0; l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); }
    if (r <= l) throw new Error(EMPTY);

    // Fit the drawing to the poster's stage. Only a small one is enlarged.
    const long = Math.max(r - l, b - t) * cell, scale = long > SMALL ? Math.min(1, SPAN / long) : SMALL / long;
    const midX = rough.left + (l + r) / 2 * cell, midY = rough.top + (t + b) / 2 * cell;
    const onStage = ([x0, y0, x1, y1]) => [(x0 - midX) * scale + CX, (y0 - midY) * scale + CY, (x1 - midX) * scale + CX, (y1 - midY) * scale + CY];
    drawing.place(CX - midX * scale, CY - midY * scale, scale);
    for (const s of shapes) {
      s.box = onStage(s.box);
      s.spans = s.spans && s.spans.map(r => { const [x0, y0, x1, y1] = onStage([r.x0, r.y0, r.x1, r.y1]); return { x0, y0, x1, y1 }; });
      s.hot = !s.ground && s.rgb[0] > 0.45 && s.rgb[0] > 1.7 * Math.max(s.rgb[1], s.rgb[2]);
    }
    // The cells of the stage that hold a box.
    const FINE = 3, FULL = FINE * FINE, gridOver = ([x0, y0, x1, y1], extra) => {
      const x = Math.floor(x0 * RES) - extra, y = Math.floor(y0 * RES) - extra;
      return { x, y, left: x / RES, top: y / RES, w: Math.ceil(x1 * RES) + extra - x, h: Math.ceil(y1 * RES) + extra - y, cell: 1 / RES };
    };
    const signal = shapes.filter(s => s.hot), first = shapes.findIndex(s => s.hot), stage = onStage([l, t, r, b].map((v, i) => (i & 1 ? rough.top : rough.left) + v * cell));
    let warp = null;
    if (signal.length && nearestOutside(solid(spread(signal, rough, 4)), rough.w, rough.h).radius * cell * scale < RED) {
      const near = gridOver([0, 1, 2, 3].map(n => (n < 2 ? Math.max : Math.min)(stage[n], (n < 2 ? Math.min : Math.max)(...signal.map(s => s.box[n])))), 2);
      await see(drawing, shapes.slice(first), near, FINE);
      warp = openSliver(spread(signal, near, FULL), signal, near);
    }
    const grid = gridOver(warp ? stage.map((v, n) => (n < 2 ? Math.min : Math.max)(v, warp.box[n])) : stage, 2 * PAD), color = await see(drawing, shapes, grid, FINE, warp), red = spread(signal, grid, FULL);
    const { w, h } = grid, whole = spread(shapes, grid, FULL);

    // Keep a dark moat between the signal and everything else.
    const room = new Float32Array(w * h).fill(1), redCells = [];
    let warm = null, warmFaces = [];
    for (let i = 0; i < red.length; i++) if (red[i]) redCells.push(i);
    if (redCells.length) {
      const near = cut(redCells, red, w, 0, 0), soft = soften(near.cov, near.w), inside = solid(soft);
      const { dist } = edgeBand(isolines(soft, near.w, 0.5, border(inside, near.w, near.h)), near.w, near.h, MOAT * RES + 2);
      for (let i = 0; i < soft.length; i++) room[(near.y + ((i / near.w) | 0)) * w + near.x + i % near.w] = inside[i] ? 0 : clamp(dist[i] - MOAT * RES + 0.5, 0, 1);
      warm = { soft, near };
      warmFaces = components(inside, near.w, near.h);
    }

    const out = [], stats = [], ends = {};
    const coolOnes = coolFaces(shapes.filter(s => !s.hot && s.size), FULL, room, color, w, h, drawing.hurry);
    while (coolOnes.length) contours(unpack(coolOnes.shift()), false);
    for (const cells of warmFaces) contours(cut(cells, warm.soft, warm.near.w, warm.near.x, warm.near.y), true);

    function emit(loop, from, meta, lead, { x, y }, res) {
      const pts = loop.map(([px, py]) => [(px + x + 0.5) / res, (py + y + 0.5) / res]);
      if (lengthOf(pts) >= SPECK) out.push({ ...meta, loop: startAt(pts, from, lead) });
    }

    function contours(part, isHot) {
      drawing.hurry();
      const pieces = part.single ? [null] : components(solid(part.cov), part.w, part.h);
      for (const cells of pieces) {
        const f = cells ? cut(cells, part.cov, part.w, part.x, part.y) : part;
        if (!f.inside) measure(f);
        const radius = f.radius / RES, x = f.x + grid.x, y = f.y + grid.y;
        if (radius < 1.5) continue;
        const face = stats.length, meta = { face, hot: isHot ? 1 : 0 }, light = part.size ? (0.2126 * part.rgb[0] + 0.7152 * part.rgb[1] + 0.0722 * part.rgb[2]) / part.size / 255 : 0;
        const tilt = [Math.cos(LIGHT) * TILT, Math.sin(LIGHT) * TILT], p = radius >= 12 ? 2 : 1;
        const { paper, fields, w: hw, h: hh } = hill(f, RES, p, SOFT.map(k => Math.max(1.2, k * radius)), tilt);
        const { F, top } = fields[fields.length - 1], rim = [], near = [], own = [];
        // The outline is read from the paper on the fine grid, everything above it from the hill.
        for (let i = 0; i < f.cov.length - f.w - 1; i++) if (f.dist[i] < 8 && f.dist[i] + f.dist[i + 1] + f.dist[i + f.w] + f.dist[i + f.w + 1]) rim.push(i);
        for (let j = 0; j < hw * (hh - 1); j++) {
          if (f.inside[(((j / hw) | 0) * f.w + j % hw) * p]) own.push(j);
          if (j % hw < hw - 1 && (F[j] > 0 || F[j + 1] > 0 || F[j + hw] > 0 || F[j + hw + 1] > 0)) near.push(j);
        }
        // Every fourth line is heavier, and every crest ends on the same beat: a heavy ring, then two fine ones.
        const start = (INSET + 0.15) * (TILT + Math.sqrt(1 + TILT * TILT)), reach = Math.min(top * CREST, summit(own, F, top)) - start;
        const run = k => (Math.pow(OPEN, k) - 1) / (OPEN - 1), strain = k => Math.abs(Math.log(reach / run(k - 1) / STEP));
        let n = 1;
        if (radius >= 5) { n = 3; while (strain(n + 4) < strain(n)) n += 4; }
        const levels = [Math.min(INSET, radius / 2)];
        for (let k = 1; k < n; k++) levels.push(start + reach / run(n - 1) * run(k));
        let crest = own[0];
        for (const c of own) if (F[c] > F[crest]) crest = c;
        const place = c => [((c % hw) * p + x + 0.5) / RES, (((c / hw) | 0) * p + y + 0.5) / RES], from = place(crest);
        if (isHot) { // draw from the tapering end: the one farther from the centre of mass
          const [p1, p2] = farthestPair(own, hw).map(([px, py]) => place(py * hw + px));
          let mx = 0, my = 0;
          for (const c of own) { const [px, py] = place(c); mx += px / own.length; my += py / own.length; }
          const far = e => Math.hypot(e[0] - mx, e[1] - my);
          ends[face] = far(p1) >= far(p2) ? [p1, p2] : [p2, p1];
        }
        const pen = ends[face] ? ends[face][0] : from, blend = new Float32Array(F.length);
        for (const { pts } of isolines(paper, f.w, levels[0], rim)) emit(pts, pen, { ...meta, i: 0, n }, isHot ? 0 : FAN * (n - 1), { x, y }, RES);
        for (let i = 1; i < n; i++) {
          const k = Math.min(1, (levels[i] - levels[1]) / (RELAX * top)) * (fields.length - 1), a = Math.min(fields.length - 2, k | 0), A = fields[a].F, B = fields[a + 1].F;
          for (let j = 0; j < blend.length; j++) blend[j] = A[j] + (B[j] - A[j]) * (k - a);
          const at = { x: (x + 0.5) / p - 0.5, y: (y + 0.5) / p - 0.5 };
          for (const { pts } of isolines(blend, hw, levels[i], near)) emit(pts, pen, { ...meta, i, n }, isHot ? 0 : FAN * (n - 1 - i), at, RES / p);
        }
        stats.push({ hot: isHot, light: +light.toFixed(3), radius: +radius.toFixed(1), size: Math.round(f.size / RES / RES), levels: n, crest: from.map(Math.round) });
      }
    }

    let lit = 0, accent = 0, hills = 0;
    for (let i = 0; i < whole.length; i++) { lit += whole[i]; accent += red[i]; }
    for (const s of stats) if (s.levels > 1) hills += s.size * RES * RES;
    if (hills < lit / 2) throw new Error("Contour needs broader shapes. Enlarge the subject and draw solid faces.");

    halo(whole, grid, emit);
    // Tone runs from the darkest cool paint in the drawing to the lightest.
    const tones = stats.filter(s => !s.hot).map(s => s.light), lo = Math.min(...tones), hi = Math.max(...tones);
    const pared = tolerance => out.map(({ loop, ...l }) => {
      const pts = simplify(loop, tolerance).map(([x, y]) => [+x.toFixed(2), +y.toFixed(2)]), s = stats[l.face];
      return { ...l, len: +lengthOf(pts).toFixed(1), pts, tone: !s || l.hot || hi - lo < 0.02 ? 1 : +((s.light - lo) / (hi - lo)).toFixed(3) };
    });
    const result = { lines: [], ends, litShare: lit / (W * H * RES * RES), accentShare: accent / lit, faces: stats };
    for (let tolerance = TOLERANCE; tolerance < 1; tolerance *= 1.4) { // past half a line's width the curves would show corners
      result.lines = pared(tolerance);
      if (JSON.stringify(result).length < MAX_CHARS) return result;
    }
    throw new Error(CROWDED);
  }

  // A red sliver too thin to hold its lines is opened about its own long axis; both tips stay put.
  function openSliver(red, shapes, grid) {
    const { w, h } = grid, mask = solid(red), { dist } = nearestOutside(mask, w, h);
    let main = [], radius = 0;
    for (const cells of components(mask, w, h)) if (cells.length > main.length) main = cells;
    for (let i = 0; i < mask.length; i++) if (mask[i]) radius = Math.max(radius, dist[i] / RES);
    const by = RED / radius;
    if (!main.length || by < 1.1) return null;
    let [p, q] = farthestPair(main, w).map(([x, y]) => [(x + grid.x) / RES, (y + grid.y) / RES]);
    let len = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (main.length / RES / RES > 1.5 * radius * len) { // a bar has corners for tips: take its middle line instead
      let mx = 0, my = 0, xx = 0, xy = 0, yy = 0;
      for (const c of main) { mx += c % w / main.length; my += ((c / w) | 0) / main.length; }
      for (const c of main) { const x = c % w - mx, y = ((c / w) | 0) - my; xx += x * x; xy += x * y; yy += y * y; }
      const turn = Math.atan2(2 * xy, xx - yy) / 2;
      p = [(mx + grid.x) / RES, (my + grid.y) / RES];
      q = [p[0] + Math.cos(turn), p[1] + Math.sin(turn)];
      len = 1;
    }
    const nx = -(q[1] - p[1]) / len, ny = (q[0] - p[0]) / len;
    const across = Array.from(main, c => (c % w) * nx + ((c / w) | 0) * ny), wide = (across.reduce((a, b) => Math.max(a, b)) - across.reduce((a, b) => Math.min(a, b))) / RES;
    if (wide > 6 * radius) return null; // it bends: opening it would only pull it out of shape
    const inMain = new Uint8Array(w * h), whole = new Set();
    for (const c of main) inMain[c] = 1;
    for (const s of shapes) {
      let here = 0, all = 0;
      for (let i = 0; i < s.size; i++) if (s.fill[i] > 4) { all++; here += inMain[s.cells[i]]; }
      if (here > 0.9 * all) whole.add(s);
    }
    const m = Math.min(by, 5) - 1, matrix = [1 + m * nx * nx, m * nx * ny, m * nx * ny, 1 + m * ny * ny];
    matrix.push(p[0] - matrix[0] * p[0] - matrix[2] * p[1], p[1] - matrix[1] * p[0] - matrix[3] * p[1]);
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (const c of main) {
      const [x0, y0, x1, y1] = moveBox([c % w, (c / w) | 0, c % w + 1, ((c / w) | 0) + 1].map((v, i) => (v + (i & 1 ? grid.y : grid.x)) / RES), matrix);
      box[0] = Math.min(box[0], x0); box[1] = Math.min(box[1], y0); box[2] = Math.max(box[2], x1); box[3] = Math.max(box[3], y1);
    }
    return { matrix, shapes: whole, box };
  }

  // The halo is the same hill, seen from outside the whole silhouette. It keeps out of any hole or
  // gap too tight to hold all of it and still read as empty.
  function halo(whole, grid, emit) {
    const reach = HALO[HALO.length - 1], pad = Math.ceil(reach + 2.5 * HALO_SOFT) + 6, ox = Math.floor(grid.x / RES) - pad, oy = Math.floor(grid.y / RES) - pad;
    const w = Math.ceil(grid.w / RES) + 2 * pad + 1, h = Math.ceil(grid.h / RES) + 2 * pad + 1, cov = new Float32Array(w * h);
    for (let y = 0, i = 0; y < grid.h; y++) for (let x = 0; x < grid.w; x++, i++) if (whole[i]) cov[(Math.floor((y + grid.y) / RES) - oy) * w + Math.floor((x + grid.x) / RES) - ox] += whole[i] / RES / RES;
    const { dist } = nearestOutside(where(cov, c => c < 0.5), w, h), { dist: gap } = nearestOutside(where(dist, d => d < GAP), w, h);
    for (let i = 0; i < cov.length; i++) cov[i] = Math.max(cov[i], clamp(gap[i] - GAP + 0.5, 0, 1));
    for (const cells of components(where(cov, c => c < 0.5), w, h)) {
      let deep = 0;
      for (const c of cells) if (dist[c] > deep) deep = dist[c];
      if (cells[0] && deep < HOLE) for (const c of cells) cov[c] = 1;
    }
    const outside = soften(cov.map(c => 1 - c), w);
    const sky = measure({ cov: outside, w, h }), rim = new Uint8Array(w * h);
    for (let i = 0; i < rim.length; i++) { const x = i % w, y = (i / w) | 0; rim[i] = sky.dist[i] < pad - 6 && x > 1 && y > 1 && x < w - 2 && y < h - 2 ? 1 : 0; }
    const { fields: [{ F }], w: hw, h: hh } = hill(sky, 1, 2, [HALO_SOFT], [0, 0], rim);
    const near = [];
    for (let y = 0; y < hh - 1; y++) for (let x = 0; x < hw - 1; x++) { const j = y * hw + x; if (F[j] < 60 && F[j] > -9 && F[j + hw + 1] < 60) near.push(j); }
    HALO.forEach((level, i) => {
      for (const { pts, closed } of isolines(F, hw, level, near)) if (closed) emit(pts, [CX, CY], { face: -1, hot: 0, i, n: HALO.length }, 0, { x: (ox + 0.5) / 2 - 0.5, y: (oy + 0.5) / 2 - 0.5 }, 0.5);
    });
  }

  async function lines(svgText) {
    const drawing = mount(svgText);
    try { return await trace(drawing); } finally { drawing.remove(); }
  }

  // ---------------------------------------------------------------- the painter
  // Lines lie closest at the edge and open toward the crest, so their weight grows with the room
  // they have: shrunk to a thumbnail the poster stays bright, at full size the gaps stay open.
  const LOOK = {
    fine: 0.92, heavy: 1.6, edge: 1.45, hotWeight: 1.1, open: 1.04, swell: 0.7, most: 2, shade: 0.12, haze: "#5a7fb0", haloAlpha: 0.8,
    blue: [[0, "#3888ff"], [0.35, "#58a8ff"], [0.7, "#92d5ff"], [1, "#dff4ff"]],
    red: [[0, "#ff2436"], [0.5, "#ff4133"], [1, "#ff8357"]],
  };
  const ease = x => x <= 0 ? 0 : x >= 1 ? 1 : 0.5 - Math.cos(Math.PI * x) / 2;
  const mix = (stops, t) => {
    let k = 1;
    while (k < stops.length - 1 && stops[k][0] < t) k++;
    const [a, ca] = stops[k - 1], [b, cb] = stops[k], f = clamp((t - a) / (b - a), 0, 1);
    return "rgb(" + [1, 3, 5].map(i => Math.round(parseInt(ca.slice(i, i + 2), 16) * (1 - f) + parseInt(cb.slice(i, i + 2), 16) * f)).join(",") + ")";
  };

  // Beats of an 8 second loop, stretched to the length asked for: the still holds, lines sink from
  // edge to crest, faces draw from crest to edge one after another, and the signal draws last from
  // its tip to its tail.
  const LOOP = 8, CLEAR = 1.55, DRAW = 2.3, SIGNAL = 4.75, DONE = 6.25;

  function painter(ctx, drawing) {
    const lines = drawing.lines.map(l => {
      const path = new Path2D();
      path.moveTo(l.pts[0][0], l.pts[0][1]);
      for (let k = 1; k < l.pts.length; k++) path.lineTo(l.pts[k][0], l.pts[k][1]);
      if (l.face < 0) return { ...l, path, width: LOOK.fine, color: LOOK.haze, alpha: LOOK.haloAlpha * Math.pow(1 - l.i / l.n, 1.3) };
      const heavy = l.i % 4 === 0, up = l.n > 1 ? l.i / (l.n - 1) : 1, high = l.n > 1 ? up : 0; // a line alone is an edge
      const swell = Math.min(LOOK.most, Math.pow(LOOK.open, l.i) * (1 + LOOK.swell * clamp((high - 0.55) / 0.45, 0, 1)));
      return {
        ...l, path, up, alpha: 1,
        width: swell * (l.hot ? LOOK.hotWeight : 1) * (heavy ? (l.i || l.hot ? LOOK.heavy : LOOK.edge) : LOOK.fine),
        color: mix(l.hot ? LOOK.red : LOOK.blue, l.hot ? high : high * (1 - LOOK.shade * (1 - l.tone))),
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
