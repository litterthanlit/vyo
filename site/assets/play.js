/* The V plays back. It does what Vyo does, under the pointer: code turns into cut shapes, tiles hop and change colour,
   and a click draws the whole letter again. The picture itself is never touched. The first contact reads the same SVG for
   its cells and lays a canvas over it with its own print of the V. The canvas shows only while something is out of place. */
(() => {
  "use strict";
  const hero = document.querySelector(".hero-v");
  const img = hero.querySelector("img");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const PAPER = "#f3f1ea", INK = "#0b0b0c";
  const PAD = 20; /* room around the V for a hop, no wider than the narrowest gutter */
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  const nums = (el, name) => el.getAttribute(name).match(/-?[\d.]+/g).map(Number);
  const key = (c, r) => c * 1000 + r;
  const now = () => performance.now();

  /* Every length below is in cells, except where the canvas is drawn on. */
  const read = (text) => {
    const svg = new DOMParser().parseFromString(text, "image/svg+xml").documentElement;
    const [black, letters] = svg.querySelectorAll(":scope > path, :scope > g");
    const cell = +black.getAttribute("d").match(/v([\d.]+)/)[1];
    const paths = Object.fromEntries([...svg.querySelectorAll("defs path")].map((p) => [`#${p.id}`, new Path2D(p.getAttribute("d"))]));
    const rows = new Map(); /* the lines of code: from a to b, black along its runs */
    const line = (r, a, b) => {
      const row = rows.get(r) ?? rows.set(r, { r, a, b, runs: [] }).get(r);
      row.a = Math.min(row.a, a);
      row.b = Math.max(row.b, b);
      return row;
    };
    for (const [, x, y, w] of black.getAttribute("d").matchAll(/M([\d.]+) ([\d.]+)h([\d.]+)/g)) {
      const run = [x / cell, (+x + +w) / cell].map(Math.round);
      line(Math.round(y / cell), ...run).runs.push(run);
    }
    const shape = (use) => {
      const [x, y, k] = nums(use, "transform");
      return { path: paths[use.getAttribute("href")], x: x / cell, y: y / cell, k: k / cell };
    };
    const tiles = [...svg.querySelectorAll(".t g")].map((g) => {
      const [x, y, w] = nums(g.firstChild, "d").map((v) => v / cell);
      const own = g.firstChild.getAttribute("fill");
      return { ...shape(g.lastChild), x, y, w, own, colour: own, near: [], delay: parseFloat(g.style.animationDelay) - 560 };
    });
    const colours = [...new Set(tiles.map((t) => t.own))].filter((c) => c !== "#e4dcc6"); /* too close to the paper to borrow */
    const cuts = [...new Set(tiles.map((t) => t.path))];
    /* What is on each square of the grid: a tile, or a printed letter. A letter always turns into the same shape. */
    const grid = new Map();
    for (const t of tiles) for (let i = 0; i < t.w; i++) for (let j = 0; j < t.w; j++) grid.set(key(Math.round(t.x) + i, Math.round(t.y) + j), t);
    for (const t of tiles) {
      for (let i = 0; i < t.w; i++) {
        for (const [c, r] of [[i, -1], [i, t.w], [-1, i], [t.w, i]]) {
          const other = grid.get(key(Math.round(t.x) + c, Math.round(t.y) + r));
          if (other && !t.near.includes(other)) t.near.push(other);
        }
      }
    }
    for (const use of [...letters.children, ...svg.querySelectorAll(":scope > use")]) {
      const s = shape(use);
      const [c, r] = [Math.floor(s.x + 0.01), Math.floor(s.y + 0.01)];
      const black = line(r, c, c + 1).runs.some(([a, b]) => c >= a && c < b);
      const cut = cuts.includes(s.path) ? s.path : cuts[parseInt(use.getAttribute("href").slice(2), 10) % cuts.length];
      grid.set(key(c, r), { ...s, letter: true, c, r, cut, shy: 0.7 + Math.random() * 0.5, ink: use.getAttribute("fill") ?? PAPER, ground: black ? INK : PAPER });
    }
    return { cell, box: nums(svg, "viewBox"), grid, tiles, colours, rows: [...rows.values()] };
  };

  let V = null; /* the picture on screen now: its cells, and where they fall */
  let canvas, ctx;
  let live = new Set(); /* the letters and tiles the canvas is drawing */
  let frame = 0, timer = 0, last = 0, replayed = -1e9;
  let drawn = now() + 1900; /* the picture is still drawing itself until then */

  const rest = (t) => Object.assign(t, { colour: t.own, next: null, flip: 1, spin: 0, vspin: 0, z: 0, vz: 0, sq: 0, vsq: 0, ox: 0, oy: 0, vx: 0, vy: 0, up: 1, vup: 0, size: 1, hide: 0, show: 0, kick: null, push: null, back: 0 });
  const reset = () => {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
    frame = 0;
    live.clear();
    if (!V) return;
    V.tiles.forEach(rest);
    V.rows.forEach((row) => Object.assign(row, { shut: 0, hide: 0, show: 0 }));
    canvas.hidden = true;
  };

  const files = {};
  const prepare = async () => {
    const src = img.currentSrc.split("#")[0];
    files[src] ??= fetch(src).then((r) => r.text()).then(read);
    const print = new Image();
    print.src = `${src}#still`;
    const [data] = await Promise.all([files[src], print.decode()]);
    if (V || src !== img.currentSrc.split("#")[0]) return;
    if (!canvas) {
      canvas = document.createElement("canvas");
      canvas.setAttribute("aria-hidden", "true");
      img.parentElement.after(canvas);
    }
    /* The picture is fitted to the top right of its box, and the browser snaps it to whole pixels. So does this. */
    const px = devicePixelRatio;
    const [home, at] = [hero.getBoundingClientRect(), img.getBoundingClientRect()];
    const [vx, vy, vw, vh] = data.box;
    const scale = Math.min(at.width / vw, at.height / vh);
    const pad = Math.round(PAD * px);
    const left = Math.round((at.right - vw * scale) * px), top = Math.round(at.top * px);
    const wide = Math.round(at.right * px) - left, tall = Math.round((at.top + vh * scale) * px) - top;
    canvas.width = wide + pad * 2;
    canvas.height = tall + pad * 2;
    canvas.style.cssText = `left:${(left - pad) / px - home.left}px;top:${(top - pad) / px - home.top}px;width:${canvas.width / px}px;height:${canvas.height / px}px`;
    V = {
      ...data, px, unit: data.cell * scale,
      x: (c) => ((c * data.cell - vx) * wide) / vw + pad,
      y: (r) => ((r * data.cell - vy) * tall) / vh + pad,
      X: (c) => Math.round(V.x(c)),
      Y: (r) => Math.round(V.y(r)),
      at: (e) => {
        const box = hero.getBoundingClientRect();
        return { x: (e.clientX - box.left - left / px + home.left) / (data.cell * scale) + vx / data.cell, y: (e.clientY - box.top - top / px + home.top) / (data.cell * scale) + vy / data.cell };
      },
    };
    reset();
    /* The V at rest, drawn once. Every frame starts from it, so what moves always meets it edge to edge. */
    V.print = canvas.cloneNode();
    const paper = V.print.getContext("2d", { alpha: false });
    paper.fillStyle = PAPER;
    paper.fillRect(0, 0, canvas.width, canvas.height);
    paper.drawImage(print, pad, pad, wide, tall);
    ctx = canvas.getContext("2d", { alpha: false });
  };
  const under = (p) => V.grid.get(key(Math.floor(p.x), Math.floor(p.y)));

  /* A new colour that no touching tile has or will go back to. When there is none, the tile only shows one in passing. */
  const recolour = (t) => {
    const taken = new Set([t.own, t.colour, ...t.near.flatMap((o) => [o.own, o.colour, o.next])]);
    const free = V.colours.filter((c) => !taken.has(c));
    t.home = !free.length;
    t.next = any(free.length ? free : V.colours.filter((c) => c !== t.colour));
  };
  const add = (item) => { live.add(item); wake(); };

  /* A letter: it shuts, a cut shape springs open in its place, and about a second later it is code again. */
  const print = (cell, wait) => {
    const t = now() + wait;
    const stay = t + 520 + Math.random() * 420;
    if (live.has(cell)) { if (now() < cell.until) cell.until = Math.max(cell.until, stay); return; }
    const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([c, r]) => V.grid.get(key(cell.c + c, cell.r + r))?.colour);
    cell.colour = any(V.colours.filter((c) => !near.includes(c)));
    cell.from = t;
    cell.until = stay;
    add(cell);
  };
  /* Some letters are shyer than others, so the trail has a ragged edge. */
  const brush = (p, radius, pace) => {
    for (let c = Math.floor(p.x - radius); c <= p.x + radius; c++) {
      for (let r = Math.floor(p.y - radius); r <= p.y + radius; r++) {
        const far = Math.hypot(c + 0.5 - p.x, r + 0.5 - p.y);
        const cell = V.grid.get(key(c, r));
        if (cell?.letter && far < radius * cell.shy) print(cell, far * pace);
      }
    }
  };
  /* A tile: it jumps the way the pointer is going, turns over in the air and lands. */
  const kick = (t, dx, dy, wait, nudge) => {
    if (t.kick || t.z || t.flip < 1 || t.up < 0.95 || t.hide) return;
    t.kick = { at: now() + wait, dx, dy, nudge };
    add(t);
  };

  const replay = (p) => {
    const t = now();
    if (t - replayed < 420) return;
    replayed = t;
    const far = (x, y) => Math.min(260, Math.hypot(x - p.x, y - p.y) * 13);
    const end = Math.max(...V.rows.map((row) => row.r));
    V.rows.forEach((row) => Object.assign(row, { hide: t + far(p.x, row.r), show: t + 330 + (row.r / end) * 560 }));
    V.tiles.forEach((o) => { Object.assign(o, { hide: t + far(o.x + o.w / 2, o.y + o.w / 2), show: t + 600 + o.delay * 0.9, kick: null, push: null }); live.add(o); });
    wake();
  };

  /* One damped spring, stepped: `rate` is how fast it swings, `damp` how soon it stops. */
  const spring = (o, at, speed, to, rate, damp, dt) => {
    o[speed] += ((to - o[at]) * rate * rate - 2 * damp * rate * o[speed]) * dt;
    o[at] += o[speed] * dt;
    if (Math.abs(o[at] - to) < 0.004 && Math.abs(o[speed]) < 0.06) { o[at] = to; o[speed] = 0; return false; }
    return true;
  };

  /* Moves a tile on by dt. Says whether it still has somewhere to go. */
  const step = (t, time, dt) => {
    if (t.kick && time >= t.kick.at) {
      const { dx, dy, nudge } = t.kick;
      t.kick = null;
      recolour(t);
      t.flip = 0;
      t.side = Math.abs(dx) > Math.abs(dy);
      t.vz = 6 + t.w;
      t.vx += dx * 5;
      t.vy += dy * 5;
      t.spin -= (dx + dy < 0 ? -1 : 1) * Math.PI * 2;
      if (nudge) {
        for (const o of t.near) {
          const x = o.x + o.w / 2 - t.x - t.w / 2, y = o.y + o.w / 2 - t.y - t.w / 2;
          const hit = (8 * Math.min(1, 0.45 + t.w / o.w / 3)) / Math.hypot(x, y);
          if (!o.kick && !o.z && !o.hide) { o.push = { at: time + 60, x: x * hit, y: y * hit }; live.add(o); }
        }
      }
    }
    if (t.push && time >= t.push.at) { t.vx += t.push.x; t.vy += t.push.y; t.push = null; }
    if (t.hide && time >= t.hide) {
      t.size = Math.max(0, t.size - dt / 0.11);
      if (t.size) return true;
      const { show } = t;
      Object.assign(rest(t), { show, up: 0 }); /* gone: it comes back from below, in its own colour */
    }
    if (t.show) {
      if (time < t.show) return true;
      t.show = 0;
    }
    let busy = !!(t.kick || t.push);
    if (t.flip < 1) {
      t.flip = Math.min(1, t.flip + dt / 0.2);
      if (t.flip >= 0.5 && t.next) { t.colour = t.next; t.next = null; t.back = time + 3200 + Math.random() * 2600; }
      if (t.flip === 1 && t.home && t.colour !== t.own) { t.next = t.own; t.flip = 0; t.home = false; }
      busy = true;
    }
    if (t.z || t.vz) {
      t.z += t.vz * dt;
      t.vz -= 62 * dt;
      if (t.z <= 0) { t.vsq = Math.min(6, -t.vz * 0.75); t.z = t.vz = 0; }
      busy = true;
    }
    busy = spring(t, "sq", "vsq", 0, 30, 0.3, dt) || busy;
    busy = spring(t, "ox", "vx", 0, 24, 0.28, dt) || busy;
    busy = spring(t, "oy", "vy", 0, 24, 0.28, dt) || busy;
    busy = spring(t, "spin", "vspin", 0, 13, 0.55, dt) || busy;
    busy = spring(t, "up", "vup", 1, 17, 0.6, dt) || busy;
    return busy;
  };

  const face = (s, path, colour) => { ctx.scale(s, s); ctx.fillStyle = colour; ctx.fill(path); };
  const box = (x, y, w, h, colour) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = colour;
    ctx.fillRect(V.X(x), V.Y(y), V.X(x + w) - V.X(x), V.Y(y + h) - V.Y(y));
  };
  /* One side of a letter's square, code or cut shape, open by this much from its middle. */
  const drawFace = (cell, open, code) => {
    const { c, r } = cell, x = V.X(c), y = V.Y(r), w = V.X(c + 1) - x, h = V.Y(r + 1) - y;
    const u = V.unit * V.px;
    box(c, r, 1, 1, cell.ground);
    ctx.setTransform(1, 0, 0, open, x + w / 2, y + h / 2);
    if (code) {
      ctx.translate(V.x(cell.x) - x - w / 2, V.y(cell.y) - y - h / 2);
      face(cell.k * u, cell.path, cell.ink);
    } else {
      ctx.fillStyle = cell.colour;
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.translate(-u / 2, -u / 2);
      face(u / 24, cell.cut, INK);
    }
  };
  /* Shuts, opens past full size, waits, shuts, and is a letter again. Says whether there is more to come. */
  const drawLetter = (cell, time) => {
    const t = time - cell.from, left = time - cell.until;
    if (t < 0) return true;
    if (left > 200) return false;
    if (t < 60) drawFace(cell, 1 - t / 60, true);
    else if (left > 90) drawFace(cell, (left - 90) / 110, true);
    else if (left > 0) drawFace(cell, 1 - left / 90, false);
    else { const s = Math.min(1, (t - 60) / 260) - 1; drawFace(cell, 1 + 3.4 * s * s * s + 2.4 * s * s, false); }
    return true;
  };
  const drawTile = (t) => {
    if (!t.up && t.show) return;
    const u = V.unit * V.px;
    const x = V.X(t.x), y = V.Y(t.y), w = V.X(t.x + t.w) - x, h = V.Y(t.y + t.w) - y;
    const turn = Math.max(0.04, Math.abs(Math.cos(Math.PI * t.flip))) * t.size;
    /* Squashed against its lower edge, so it lands on something. */
    ctx.setTransform(1, 0, 0, 1, x + w / 2 + t.ox * u, y + h + (t.oy - t.z + (1 - t.up) * 2.5) * u);
    ctx.globalAlpha = Math.max(0, Math.min(1, t.up * 3.3));
    ctx.scale(1 + t.sq * 0.6, 1 - t.sq);
    ctx.translate(0, -h / 2);
    ctx.scale(t.side ? turn : t.size, t.side ? t.size : turn);
    ctx.fillStyle = t.colour;
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.translate(V.x(t.x + t.w / 2) - x - w / 2, V.y(t.y + t.w / 2) - y - h / 2);
    ctx.rotate(t.spin);
    ctx.translate((-t.w * u) / 2, (-t.w * u) / 2);
    face((t.w * u) / 24, t.path, INK);
    ctx.globalAlpha = 1;
  };

  const begin = () => {
    canvas.hidden = false;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(V.print, 0, 0);
  };
  const tick = (time) => {
    const past = Math.min(0.05, Math.max(0, (time - last) / 1000));
    last = time;
    let busy = false, soon = Infinity;
    const tiles = [];
    for (const t of live) {
      if (t.letter) continue;
      let moving = false;
      for (let i = 0; i < 6; i++) moving = step(t, time, past / 6);
      if (!moving && t.colour !== t.own) {
        /* Resting in a borrowed colour. It goes home later, with a small hop. */
        if (time >= t.back) { t.next = t.own; t.flip = 0; t.vz = 6; moving = true; } else soon = Math.min(soon, t.back);
      }
      if (moving) busy = true;
      else if (t.colour === t.own) { live.delete(t); continue; }
      tiles.push(t);
    }
    begin();
    for (const cell of live) if (cell.letter) { if (drawLetter(cell, time)) busy = true; else live.delete(cell); }
    for (const row of V.rows) {
      if (time >= row.show) row.shut = Math.max(0, row.shut - past / 0.24);
      else if (time >= row.hide) row.shut = Math.min(1, row.shut + past / 0.12);
      if (time < row.show || row.shut) busy = true;
      const from = row.b - Math.ceil((row.b - row.a) * row.shut);
      if (row.shut) box(from, row.r, row.b - from, 1, PAPER);
    }
    for (const t of tiles) box(t.x, t.y, t.w, t.w, PAPER);
    tiles.sort((a, b) => a.z - b.z).forEach(drawTile);
    frame = busy ? requestAnimationFrame(tick) : 0;
    if (busy) return;
    if (soon < Infinity) timer = setTimeout(wake, soon - time);
    else canvas.hidden = true;
  };
  const wake = () => {
    if (frame) return;
    clearTimeout(timer);
    last = now();
    frame = requestAnimationFrame(tick);
  };

  let was = null; /* where the pointer last was, and the tile it was on */
  const sweep = (p) => {
    const from = was ?? { ...p, on: null };
    const dx = p.x - from.x, dy = p.y - from.y, far = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(far * 2));
    let on = from.on;
    for (let i = 1; i <= steps; i++) {
      const q = { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps };
      const hit = under(q);
      if (hit && !hit.letter && hit !== on) kick(hit, dx / (far || 1), dy / (far || 1), (i / steps) * 40, true);
      on = hit;
      brush(q, 1.8, 34);
    }
    was = { ...p, on };
  };
  /* A finger gets the same from one spot: a ring that runs outwards. */
  const ripple = (p) => {
    brush(p, 3.6, 55);
    const hit = under(p);
    for (const t of V.tiles) {
      const x = t.x + t.w / 2 - p.x, y = t.y + t.w / 2 - p.y, far = Math.hypot(x, y);
      if (t === hit || far < 3.6) kick(t, x / (far || 1), y / (far || 1), t === hit ? 0 : far * 55, true);
    }
  };
  /* With reduced motion, the one cell under the pointer changes colour and nothing moves. */
  const tint = (hit) => {
    if (hit === was?.on) return;
    reset();
    was = { on: hit };
    if (!hit) return;
    begin();
    if (hit.letter) { hit.colour = any(V.colours); drawFace(hit, 1, false); }
    else { recolour(hit); hit.colour = hit.next; drawTile(hit); }
  };

  hero.addEventListener("pointerenter", () => prepare().catch(() => {}));
  hero.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch" || now() < drawn) return;
    if (V && V.px !== devicePixelRatio) { reset(); V = null; }
    if (!V) return void prepare().catch(() => {});
    const p = V.at(e);
    button.style.cursor = under(p) && !still.matches ? "pointer" : "";
    if (still.matches) tint(under(p)); else sweep(p);
  });
  hero.addEventListener("pointerleave", () => { if (V && still.matches) tint(null); was = null; });

  /* The button lies over the picture and draws nothing but its focus ring. */
  const button = document.createElement("button");
  button.type = "button";
  button.setAttribute("aria-label", "Replay the drawing");
  hero.append(button);
  let touch = false, tapped = -1e9;
  button.addEventListener("pointerdown", (e) => { touch = e.pointerType === "touch"; });
  button.addEventListener("click", async (e) => {
    if (still.matches || now() < drawn) return;
    try { await prepare(); } catch (_) { return; }
    if (!V) return;
    if (!e.detail) return replay({ x: V.box[0] / V.cell, y: 0 }); /* from the keyboard */
    const p = V.at(e);
    if (!under(p)) return;
    /* One tap ripples; a second straight after draws it all again. */
    if (touch && now() - tapped > 350) { tapped = now(); ripple(p); } else replay(p);
  });
  const calm = () => { reset(); button.hidden = still.matches; };
  still.addEventListener("change", calm);
  calm();

  /* A new size or the other V starts from rest, and so does coming back after scrolling away. */
  const forget = () => { reset(); V = null; };
  img.addEventListener("load", () => { drawn = now() + 1900; forget(); });
  new ResizeObserver(forget).observe(img);
  new IntersectionObserver(([e]) => { if (!e.isIntersecting) reset(); }).observe(hero);
})();
