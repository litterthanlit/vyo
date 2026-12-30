// The object is printed in ink: two drums, blue and vermilion, on cream paper. Nothing else touches the sheet.
// Each drum gets a plate (0 paper, 1 ink). The plates are screened, worn by the press, and multiplied onto the paper.
(function () {
  "use strict";
  const { Z, W2, H2, clamp, lerp, smooth, hash, rgb, coverage, visible, words } = window.LUM;
  const N = W2 * H2, TAU = Math.PI * 2;
  const PAPER = rgb("#F6F0E2"), BLUE = rgb("#14238C"), RED = rgb("#F5401F");

  // Where the screen opens from, how many dots go round it, how far the red drum slipped, and where the blue drum lifts (centre, half width, half height).
  const SHEET = {
    hypher: { eye: [796, 44], ring: 190, slip: [-4.5, -1], lift: [628, 800, 62, 210] },
    redis: { eye: [346.5, 243.5], ring: 116, slip: [4, 5], lift: [508, 300, 58, 190] },
  };

  // Ink wanted on each face. t runs from the edge at the crease (or leading edge) across the face, r from nose to tail.
  const TONE = {
    wing: (t) => 1.16 - 1.04 * Math.pow(t, 0.8),
    inner: (t, r) => 1.3 - 0.62 * smooth(0.5, 1, r) * smooth(0.02, 0.4, t) * (1 - smooth(0.4, 0.9, t)),
    keel: (t, r) => 1.24 - 0.96 * Math.pow(t, 0.85) + 0.5 * t * smooth(0.78, 1, r),
    fold: (t) => 0.62 - 1.7 * t,
    bow: (t) => 1.14 - 0.94 * Math.pow(t, 0.85),
    blade: (t, r) => 0.24 + 1.12 * Math.pow(t, 0.8) + 0.3 * smooth(0.85, 1, r),
    edge: () => 1.2,
    collar: (t) => 0.62 - 1.7 * t,
  };
  const redTone = (t) => 1.25 - 0.5 * smooth(0.55, 1, t);

  // ---- the screen: round dots that meet, then round holes that close. Dots grow with distance from the eye. ----
  const CUT = (() => { // coverage wanted -> threshold on the spot function
    const v = []; for (let i = 0; i < 200; i++) for (let j = 0; j < 200; j++) v.push(spot(i / 200, j / 200)); v.sort((a, b) => b - a);
    return (k) => v[clamp(Math.round(k * (v.length - 1)), 0, v.length - 1)];
  })();
  function spot(u, v) { return (Math.cos(TAU * u) + Math.cos(TAU * v)) / 4 + 0.5; }
  /** a, b are whole numbers, so the lattice closes on itself round the eye; their ratio is the screen angle. */
  function screen([ex, ey], ring, a, b) {
    return (x, y, k, face) => {
      if (k <= 0.02) return 0; if (k >= 0.985) return 1;
      const dx = x - ex, dy = y - ey, d = Math.hypot(dx, dy) + 1e-3, p = (ring * Math.atan2(dy, dx)) / TAU, q = (ring * Math.log(d)) / TAU;
      const u = a * p + b * q, v = b * p - a * q, cell = (TAU * d) / (ring * Math.hypot(a, b));
      if (face && k < 0.42) { // a loose dot is printed only if its middle is on the face, so no edge collects crumbs
        const du = Math.round(u) - u, dv = Math.round(v) - v, m = a * a + b * b, dp = (a * du + b * dv) / m, dq = (b * du - a * dv) / m, s = Math.exp((TAU * dq) / ring), w = (TAU * dp) / ring;
        const X = Math.round((ex + s * (dx * Math.cos(w) - dy * Math.sin(w))) * Z), Y = Math.round((ey + s * (dx * Math.sin(w) + dy * Math.cos(w))) * Z); if (!(face[Y * W2 + X] > 0.5)) return 0;
      }
      const slope = ((Math.PI / 2) * Math.hypot(Math.sin(TAU * u), Math.sin(TAU * v))) / cell / Z;
      return clamp((spot(u, v) - CUT(k)) / Math.max(slope, 0.25 / cell / Z) + 0.5, 0, 1);
    };
  }

  // ---- the press: every irregularity is read from the files -----------------------------------------------------
  function press(files) {
    const order = files.map((f, i) => [f[1], i]).sort((a, b) => a[0] - b[0] || a[1] - b[1]), rank = new Float32Array(files.length);
    order.forEach(([, i], k) => (rank[i] = k / (files.length - 1)));
    const at = (i, j, s) => rank[(((i * 73 + j * 151 + s * 37 + ((i * j) % 97) * 11) % rank.length) + rank.length) % rank.length];
    const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(0, 1, x - i), v = smooth(0, 1, y - j); return lerp(lerp(at(i, j, s), at(i + 1, j, s), u), lerp(at(i, j + 1, s), at(i + 1, j + 1, s), u), v); };
    const name = (s, k) => { let h = 2166136261 ^ k; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
    return { rank, noise, name };
  }
  /** One pinhole per file, wider for longer files; a dust speck that kept the ink off. */
  function pinholes(files, P, plate, salt, max) {
    files.forEach(([n], i) => {
      const X = P.name(n, salt) * W2, Y = P.name(n, salt + 1) * H2, R = (0.5 + max * Math.pow(P.rank[i], 5)) * Z, wob = P.name(n, salt + 2) * TAU;
      for (let y = Math.max(0, Math.floor(Y - R * 1.5)); y <= Math.min(H2 - 1, Y + R * 1.5); y++) for (let x = Math.max(0, Math.floor(X - R * 1.5)); x <= Math.min(W2 - 1, X + R * 1.5); x++) {
        const dx = x - X, dy = y - Y, rr = R * (1 + 0.16 * Math.sin(2 * Math.atan2(dy, dx) + wob) + 0.1 * Math.sin(5 * Math.atan2(dy, dx) - wob)); plate[y * W2 + x] *= clamp(Math.hypot(dx, dy) - rr + 0.5, 0, 1);
      }
    });
  }
  /** Lanes down the sheet, one per file, as wide as the file is long; the worn ones feed less ink. */
  function lanes(files, P, share, salt) {
    const w = files.map((f) => 0.4 + Math.sqrt(f[1])), sum = w.reduce((a, b) => a + b, 0), out = Array.from({ length: W2 }, () => null); let x = 0;
    files.forEach(([n], i) => { const x0 = (x / sum) * W2; x += w[i]; const x1 = (x / sum) * W2; if (P.name(n, salt) > share / files.length) return; const c = (x0 + x1) / 2, h = 0.6 + 2.6 * Math.pow(P.name(n, salt + 1), 2), from = P.name(n, salt + 2) * H2 * 0.8, len = H2 * (0.12 + 0.35 * P.name(n, salt + 3)); for (let q = Math.floor(c - h - 1); q <= c + h + 1; q++) if (q >= 0 && q < W2) out[q] = [from, from + len, clamp(h + 0.5 - Math.abs(q + 0.5 - c), 0, 1), i]; });
    return out;
  }

  window.printRiso = async function (cfg) {
    await Promise.all(['600 66px "Inter Display"', '400 13px "Commit Mono"'].map((f) => document.fonts.load(f)));
    const canvas = document.querySelector("canvas"); canvas.width = W2; canvas.height = H2;
    const g = canvas.getContext("2d"), D = window.DRAWINGS[cfg.subject], S = SHEET[cfg.subject], P = press(cfg.files), [lx, ly, lw, lh] = S.lift;
    const blue = new Float32Array(N), red = new Float32Array(N), blueDot = screen(S.eye, S.ring, 1, 1), redDot = screen(S.eye, Math.round(S.ring * 0.7), 2, 1);

    for (const f of D.faces) {
      const hot = f.ink === "red", cov = visible(f, D);
      for (let i = 0; i < N; i++) if (cov[i]) { const x = ((i % W2) + 0.5) / Z, y = (((i / W2) | 0) + 0.5) / Z, [t, r] = f.at(x, y); blue[i] = Math.min(1, blue[i] + cov[i] * blueDot(x, y, TONE[f.id](clamp(t, 0, 1), clamp(r, 0, 1)), cov)); }
      if (!hot) continue;
      const [sx, sy] = S.slip, slid = coverage(f, sx, sy);
      for (let i = 0; i < N; i++) if (slid[i]) { const x = ((i % W2) + 0.5) / Z, y = (((i / W2) | 0) + 0.5) / Z; red[i] = slid[i] * redDot(x, y, redTone(clamp(f.at(x - sx, y - sy)[0], 0, 1))); }
    }

    const streak = lanes(cfg.files, P, 12, 11), streakR = lanes(cfg.files, P, 16, 31);
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const i = y * W2 + x; if (!blue[i] && !red[i]) continue;
      const X = x / Z, Y = y / Z, tooth = 0.55 * hash(x >> 1, y >> 1, 3) + 0.45 * hash(x, y, 4), scrape = 0.72 * P.noise(X / 2.6, Y / 80, 7) + 0.28 * P.noise(X / 1.1, Y / 26, 8);
      const cloud = P.noise(X / 90, Y / 130, 2), wear = (l) => (l && y > l[0] && y < l[1] ? l[2] * smooth(0.2, 0.45, P.noise(x, Y / 16, 40 + l[3])) : 0);
      const lift = 1 - Math.hypot((X - lx) / lw, (Y - ly) / lh), dry = lift > 0 ? 0.53 * smooth(0, 0.7, lift) : 0;
      blue[i] *= (1 - wear(streak[x])) * smooth(dry - 0.03, dry + 0.03, scrape * 0.88 + tooth * 0.12 + 0.03) * (tooth < 0.035 + 0.05 * smooth(0.55, 0.9, cloud) ? 0.25 : 1);
      red[i] *= (1 - wear(streakR[x])) * (tooth < 0.03 + 0.06 * smooth(0.5, 0.9, P.noise(X / 60, Y / 90, 5)) ? 0.3 : 1);
    }
    pinholes(cfg.files, P, blue, 50, 2.6); pinholes(cfg.files, P, red, 60, 2);

    // the words go on the blue drum too, after the wear, so they stay whole
    const type = new OffscreenCanvas(W2, H2), tg = type.getContext("2d"); words(tg, cfg, "#000", "#000");
    const td = tg.getImageData(0, 0, W2, H2).data, im = g.createImageData(W2, H2), d = im.data;
    for (let y = 0; y < H2; y++) for (let x = 0; x < W2; x++) {
      const i = y * W2 + x, X = x / Z, Y = y / Z, fibre = (P.noise(X / 1.6, Y / 5, 21) + hash(x, y, 9) - 1) * 5;
      const mott = 0.45 * P.noise(X / 26, Y / 40, 22) + 0.25 * P.noise(X / 7, Y / 210, 24) + 0.3 * hash(x >> 1, y >> 1, 23), b = Math.max(blue[i] * (1 - 0.2 * mott), (td[i * 4 + 3] / 255) * (1 - 0.05 * mott)), r = red[i] * (1 - 0.1 * mott);
      for (let k = 0; k < 3; k++) d[i * 4 + k] = (PAPER[k] + fibre) * lerp(1, BLUE[k] / 255, b) * lerp(1, RED[k] / 255, r);
      d[i * 4 + 3] = 255;
    }
    g.putImageData(im, 0, 0);
    return canvas.toDataURL("image/png");
  };
})();
