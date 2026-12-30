// Fills a region with exactly `count` squares: no holes, no overlaps. Every loop is bounded.
import { key, rng } from "./util.mjs";

// Share of the area each tile size should cover, small to large.
const SHARES = {
  3: [0.16, 0.44, 0.4],
  4: [0.11, 0.34, 0.28, 0.27],
  5: [0.07, 0.26, 0.24, 0.22, 0.21],
  6: [0.05, 0.2, 0.2, 0.19, 0.18, 0.18],
  7: [0.03, 0.12, 0.15, 0.16, 0.17, 0.18, 0.19],
};

// Every mix of sizes that gives the right count and the right area, best first. With the
// larger sizes chosen, the number of 2s and 1s follows from two equations.
export function mixes(count, area) {
  const found = [];
  for (const [max, shares] of Object.entries(SHARES)) {
    const S = Number(max);
    const walk = (s, left, room, picked) => {
      if (s === 2) {
        const twos = (room - left) / 3;
        const ones = left - twos;
        if (!Number.isInteger(twos) || twos < 0 || ones < 0) return;
        const n = [ones, twos, ...picked];
        const off = n.reduce((a, k, i) => a + ((k * (i + 1) ** 2) / area - shares[i]) ** 2, 0);
        found.push({ n, off });
        return;
      }
      const ideal = (shares[s - 1] * area) / (s * s);
      for (let k = Math.max(s === S ? 1 : 0, Math.floor(ideal * 0.4)); k <= Math.ceil(ideal * 1.7) + 1 && k <= left && k * s * s <= room; k++) walk(s - 1, left - k, room - k * s * s, [k, ...picked]);
    };
    walk(S, count, area, []);
  }
  return found.sort((a, b) => a.off - b.off).map((f) => f.n);
}

const fits = (free, x, y, s) => {
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!free.has(key(x + i, y + j))) return false;
  return true;
};
// How many cells around a square are already taken or outside the region.
const contact = (free, { x, y }, s) => {
  let n = 0;
  for (let i = 0; i < s; i++) for (const k of [key(x + i, y - 1), key(x + i, y + s), key(x - 1, y + i), key(x + s, y + i)]) if (!free.has(k)) n++;
  return n;
};

// `tight` runs from 0, big tiles spread evenly, to 1, big tiles packed edge to edge.
function attempt(cells, mix, random, tight) {
  const free = new Map([...cells].filter(([, c]) => !c.loose));
  const loose = [...cells.values()].filter((c) => c.loose);
  const ones = mix[0] - loose.length;
  if (ones < 0) return { minOnes: loose.length };
  const placed = loose.map(({ x, y }) => ({ x, y, s: 1 }));
  for (let s = mix.length; s >= 2; s--) for (let n = 0; n < mix[s - 1]; n++) {
    let pick = null;
    let best = -Infinity;
    const same = placed.filter((p) => p.s === s);
    const spots = [...free.values()].filter((c) => fits(free, c.x, c.y, s));
    for (const c of spots) {
      const apart = s > 2 ? Math.min(s * 2.2, ...same.map((p) => Math.hypot(p.x - c.x, p.y - c.y))) : 0;
      // Big tiles keep away from the seam, so the turn reads small to large.
      const early = c.turn < s - 1 ? 2.5 : 0;
      const score = apart * 1.2 * (1 - tight) + contact(free, c, s) * (s > 2 ? 0.45 + tight : 1) + random() * (s > 2 ? 2 : 0.9) - early;
      if (score > best) [pick, best] = [c, score];
    }
    if (!pick) return s === 2 ? { minOnes: mix[0] + Math.min(3, Math.ceil((mix[1] - n) / 3)) } : { size: s, most: n };
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) free.delete(key(pick.x + i, pick.y + j));
    placed.push({ x: pick.x, y: pick.y, s });
  }
  for (const c of free.values()) placed.push({ x: c.x, y: c.y, s: 1 });
  return { placed };
}

// Up to `tries` packings; the caller colours them in order. Each failure packs the big tiles
// tighter. Once they are tight, a failure also rules out what did not fit: too few single cells
// for a ragged edge, or too many of a large size.
export function* packings(cells, count, seed, tries = 240) {
  let list = mixes(count, cells.size);
  let tight = 0;
  let good = 0;
  for (let i = 0; i < tries && list.length; i++) {
    const mix = list[i % Math.min(list.length, 6)];
    const result = attempt(cells, mix, rng(seed * 7919 + i), tight);
    if (result.placed) {
      if (++good > 9) return;
      yield result.placed;
      continue;
    }
    if (tight < 1) tight = Math.min(1, tight + 0.08);
    else if (result.minOnes) list = list.filter((m) => m[0] > mix[0] || m[1] < mix[1]);
    else list = list.filter((m) => (m[result.size - 1] ?? 0) <= result.most);
  }
}
