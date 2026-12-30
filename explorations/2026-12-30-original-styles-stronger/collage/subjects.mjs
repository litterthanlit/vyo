// The two drawings: faces as quads, the light on each, and the creases between them.
const lerp = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];

// The glider keeps the original outline, enlarged until the near wing leaves the sheet.
export function hypher(k = 1.215, ox = 811, oy = 40) {
  const P = (x, y) => [ox + (x - 770) * k, oy + (y - 86) * k];
  const nose = P(770, 86), tip = P(23, 462), hip = P(280, 542), keel = P(256, 796), notch = P(430, 635), heel = P(386, 706), tail = P(675, 800);
  return {
    power: 1, name: "Hypher", headline: "Switch agents without starting over.",
    accentArea: "area:hypher-web/shared",
    type: { x: 44, nameY: 1050, nameSize: 180, headY: 1146, headSize: 26 },
    faces: [
      { id: "far wing", ramp: "blue", fan: true, quad: [nose, nose, tail, notch], light: [0.75, 0.55, 0.12, 0.72], jitter: 0.34, grain: 1.7, step: 0.008, fine: 0.02, gather: { s0: 0, s1: 0.8, t0: 1, t1: 0.5 } },
      { id: "keel", ramp: "deep", fan: true, quad: [nose, nose, keel, hip], light: [0.75, 0.5, 0.25, 0.75], jitter: 0.4, grain: 1.7, step: 0.008, fine: 0.014, gather: { s0: 0, s1: 0.5, t0: 0.6, t1: 1 } },
      { id: "near wing", ramp: "ice", fan: true, quad: [nose, nose, hip, tip], light: [0.86, 0.5, 0.12, 0.72], jitter: 0.32, grain: 1.7, step: 0.008, fine: 0.02, gather: { s0: 0, s1: 0.5, t0: 1, t1: 0.7 },
        sparks: [[0.2, 0.02, 34, 3], [0.36, 0.05, 14, 5], [0.47, 0.015, 46, 3], [0.63, 0.05, 20, 4]] },
      { id: "fold", ramp: "fire", fan: true, accent: true, quad: [nose, nose, heel, keel], light: [0.6, 0.75, 0.6, 0.35], jitter: 0.62, grain: 1.0, step: 0.012, fine: 0.012, patch: 0.003, gather: { s0: 0, s1: 0.4, t0: 1, t1: 0.5 } },
    ],
    creases: [[nose, hip, 1, 5], [nose, keel, 1, 4], [nose, heel, 1, 4]],
    // For the grit dial. loose: how ragged; reach: how deep holes go; shed: share of the loose files; carry: how far they fly.
    keep: [[0, 902, 700, 1190]],
    edges: [
      { line: [nose, tip], loose: 0.2 }, { line: [nose, tail], loose: 0.35, reach: 14 }, { line: [notch, heel], loose: 0.5, reach: 12 },
      { face: 2, line: [tip, hip], loose: 1, reach: 105, shed: 3, carry: 330, dir: [-0.45, 0.89] },
      { face: 1, line: [hip, keel], loose: 0.8, reach: 75, shed: 3, carry: 300, dir: [-0.85, 0.5] },
      { face: 3, line: [keel, heel], loose: 0.8, reach: 40, shed: 0.7, carry: 160, dir: [0.5, 0.86] },
      { face: 0, line: [notch, tail], loose: 1, reach: 140, shed: 3.4, carry: 400, dir: [-0.3, 0.95] },
    ],
  };
}

// The key, folded from paper: an eight-sided bow, a ridged shank, two teeth and a red collar.
export function redis(grit = 0) {
  const deg = 38 * Math.PI / 180, k = 1.04, ox = 416, oy = 476;
  const P = (x, y) => [ox + k * ((x - 420) * Math.cos(deg) - (y - 450) * Math.sin(deg)), oy + k * ((x - 420) * Math.sin(deg) + (y - 450) * Math.cos(deg))];
  const ring = (r, i) => { const a = (i + 0.5) * Math.PI / 4 + Math.PI / 2; return P(420 + r * Math.cos(a), 222 + r * Math.sin(a)); };
  // Facet 0 is the one the shank leaves from; they run clockwise. Tone follows how far each one turns from the lamp.
  const tones = [["blue", 0.35], ["ice", 0.35], ["ice", 0.62], ["ice", 0.86], ["ice", 0.5], ["blue", 0.62], ["deep", 0.7], ["deep", 0.35]];
  // The clean print folds the bow in eight straight sides. With grit it is round again.
  const arc = i => grit ? { arc: { c: P(420, 222), r0: 100 * k, r1: 240 * k, a0: (i - 0.5) * Math.PI / 4 + Math.PI / 2 + deg, a1: (i + 0.5) * Math.PI / 4 + Math.PI / 2 + deg } } : {};
  const circle = r => Array.from({ length: 65 }, (_, i) => P(420 + r * Math.cos(i * Math.PI / 32), 222 + r * Math.sin(i * Math.PI / 32)));
  const flat = l => [l + 0.12, l + 0.12, l - 0.12, l - 0.12];
  const bow = tones.map(([ramp, l], i) => ({ id: `bow ${i}`, ramp, ...arc(i), quad: [ring(104, i - 1), ring(104, i), ring(246, i), ring(246, i - 1)], light: flat(l), jitter: 0.3, grain: 0.7, fine: 0.02, patch: 0.004, gather: { s0: 0.8, s1: 0.4, t0: 0.9, t1: 0.9 } }));
  const tooth = (y0, y1, x) => ({ id: "tooth", ramp: "ice", quad: [P(354, y0), P(354, y1), P(x, y1), P(x, y0)], light: [0.3, 0.2, 0.55, 0.75], jitter: 0.35, grain: 1.2, step: 0.05, fine: 0.02, patch: 0.004, gather: { s0: 0.8, s1: 0.9, t0: 0.4, t1: 0.8 } });
  const top = 430, end = 850, l0 = P(350, top), m0 = P(428, top), r0 = P(490, top), l1 = P(356, end - 24), m1 = P(425, end + 40), r1 = P(484, end - 14);
  return {
    power: 0.7, name: "Redis", headline: "Give a key sixty seconds to live.",
    accentPaths: ["expire", "lazyfree", "evict", "ebuckets"],
    type: { x: 44, nameY: 1076, nameSize: 180, headY: 1146, headSize: 26 },
    faces: [
      ...bow,
      tooth(560, 655, 236),
      { ...tooth(715, 800, 256), leaving: [[1.12, 0.56, 14, 9, 4], [1.30, 0.34, 10, 7, 5], [1.50, 0.50, 7, 5, 3]] },
      { id: "shank, lit side", ramp: "ice", quad: [l0, m0, m1, l1], light: [0.8, 0.5, 0.25, 0.6], jitter: 0.3, grain: 1.7, step: 0.006, fine: 0.02, patch: 0.0045, gather: { s0: 0.8, s1: 0.6, t0: 1, t1: 0.7 } },
      { id: "shank, far side", ramp: "deep", quad: [m0, r0, r1, m1], light: [0.8, 0.5, 0.25, 0.6], jitter: 0.4, grain: 1.7, step: 0.006, fine: 0.014, patch: 0.0045, gather: { s0: 0.8, s1: 0.6, t0: 1, t1: 0.5 } },
      { id: "collar, lit side", ramp: "fire", accent: true, quad: [P(306, 408), P(306, 500), P(428, 500), P(428, 408)], light: [0.6, 0.45, 0.6, 0.85], jitter: 0.5, grain: 1.2, fine: 0.012, patch: 0.003, gather: { s0: 0.4, s1: 0.8, t0: 0.6, t1: 0.6 } },
      { id: "collar, far side", ramp: "fire", accent: true, quad: [P(428, 408), P(428, 500), P(534, 500), P(534, 408)], light: [0.3, 0.2, 0.05, 0.15], jitter: 0.35, grain: 1.2, fine: 0.012, patch: 0.003, gather: { s0: 0.8, s1: 0.4, t0: 0.6, t1: 0.6 } },
    ],
    creases: [...tones.map((_, i) => [ring(103, i), ring(247, i), 2.5, 2.5, i === 7 ? 7 : Math.max(i, (i + 1) % 8)]), [P(428, 500), m1, 4, 3], [P(350, 545), P(355, 815), 3, 3], [P(428, 408), P(428, 500), 3, 3],
      [P(304, 407), P(536, 407), 4, 4], [P(304, 501), P(536, 501), 4, 4]],
    keep: [[0, 925, 840, 1190]],
    edges: [
      { line: circle(240), loose: 0.4, reach: 12 }, { line: circle(100), loose: 0.2 },
      { line: [P(306, 408), P(306, 500)], loose: 0.4 }, { line: [P(534, 408), P(534, 500)], loose: 0.4 }, { line: [P(306, 500), P(350, 500)], loose: 0.2 }, { line: [P(490, 500), P(534, 500)], loose: 0.2 },
      { line: [r0, r1], loose: 0.3 }, { line: [l1, m1, r1], loose: 0.7, reach: 26 },
      { line: [P(236, 560), P(354, 560)], loose: 0.5, reach: 16 }, { line: [P(236, 655), P(354, 655)], loose: 0.6, reach: 20 },
      { line: [P(256, 715), P(354, 715)], loose: 0.7, reach: 26 }, { line: [P(256, 800), P(354, 800)], loose: 0.8, reach: 30 },
      { face: 8, line: [P(236, 560), P(236, 655)], loose: 1, reach: 52, shed: 2, carry: 260, dir: [-0.75, 0.3] },
      { face: 9, line: [P(256, 715), P(256, 800)], loose: 1.2, reach: 84, shed: 4, carry: 330, dir: [-0.55, 0.75] },
      { face: 9, line: [P(256, 800), P(354, 800)], loose: 0.4, reach: 20, shed: 1.5, carry: 200, dir: [-0.3, 0.95] },
    ],
  };
}
