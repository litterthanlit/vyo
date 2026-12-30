// Fills a region with exactly `count` squares: no holes, no overlaps. Every loop is bounded by a count of work, never
// by the clock, so the same region always gets the same answer.
import { key, rng } from "./util.mjs";

// Share of the area each tile size should cover, small to large.
const SHARES = {
  1: [1],
  2: [0.3, 0.7],
  3: [0.16, 0.44, 0.4],
  4: [0.11, 0.34, 0.28, 0.27],
  5: [0.07, 0.26, 0.24, 0.22, 0.21],
  6: [0.05, 0.2, 0.2, 0.19, 0.18, 0.18],
  7: [0.03, 0.12, 0.15, 0.16, 0.17, 0.18, 0.19],
};
const MIXES = 60000; // the most mixes weighed per largest size

/**
 * Every mix of sizes that gives the right count and the right area, best first, as `[ones, twos, …]`. With the larger
 * sizes chosen, the number of twos and ones follows from two equations.
 */
export function mixes(count, area) {
  if (count > area) return [];
  const found = [];
  for (const [max, shares] of Object.entries(SHARES)) {
    const S = Number(max);
    if (S === 1) { if (count === area) found.push({ n: [count], off: 0 }); continue; }
    const range = (s) => {
      const ideal = (shares[s - 1] * area) / (s * s);
      const lo = Math.max(s === S ? 1 : 0, Math.floor(ideal * 0.4));
      const hi = Math.ceil(ideal * 1.7) + 1;
      return Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);
    };
    const ranges = new Map();
    for (let s = 3; s <= S; s++) ranges.set(s, range(s));
    // A large region would weigh millions of mixes that hardly differ: thin the longest lists evenly instead.
    const total = () => [...ranges.values()].reduce((n, r) => n * r.length, 1);
    while (total() > MIXES) {
      const [s, r] = [...ranges].reduce((a, b) => (b[1].length > a[1].length ? b : a));
      ranges.set(s, r.filter((_, i) => i % 2 === 0));
    }
    const walk = (s, left, room, picked) => {
      if (s === 2) {
        const twos = (room - left) / 3;
        const ones = left - twos;
        if (!Number.isInteger(twos) || twos < (S === 2 ? 1 : 0) || ones < 0) return;
        const n = [ones, twos, ...picked];
        found.push({ n, off: n.reduce((a, k, i) => a + ((k * (i + 1) ** 2) / area - shares[i]) ** 2, 0) });
        return;
      }
      for (const k of ranges.get(s)) if (k <= left && k * s * s <= room) walk(s - 1, left - k, room - k * s * s, [k, ...picked]);
    };
    walk(S, count, area, []);
  }
  return found.sort((a, b) => a.off - b.off).map((f) => f.n);
}

const fits = (free, x, y, s) => {
  for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) if (!free.has(key(x + i, y + j))) return false;
  return true;
};
/** How many cells around a square are already taken or outside the region. */
const contact = (free, { x, y }, s) => {
  let n = 0;
  for (let i = 0; i < s; i++) for (const k of [key(x + i, y - 1), key(x + i, y + s), key(x - 1, y + i), key(x + s, y + i)]) if (!free.has(k)) n++;
  return n;
};

/** One try at placing a mix. `tight` runs from 0, big tiles spread evenly, to 1, big tiles packed edge to edge. */
function attempt(cells, mix, random, tight, work) {
  const free = new Map([...cells].filter(([, c]) => !c.loose));
  const loose = [...cells.values()].filter((c) => c.loose);
  if (mix[0] < loose.length) return { minOnes: loose.length };
  const placed = loose.map(({ x, y }) => ({ x, y, s: 1 }));
  for (let s = mix.length; s >= 2; s--) {
    let spots = mix[s - 1] ? [...free.values()].filter((c) => fits(free, c.x, c.y, s)) : [];
    for (let n = 0; n < mix[s - 1]; n++) {
      let pick = null;
      let best = -Infinity;
      const same = placed.filter((p) => p.s === s);
      if (n) spots = spots.filter((c) => fits(free, c.x, c.y, s));
      work.left -= spots.length * (s + same.length / 8) + free.size / 8;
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
  }
  for (const c of free.values()) placed.push({ x: c.x, y: c.y, s: 1 });
  return { placed };
}

export const FEW = 16;
/**
 * Every way to fill the region with a handful of squares, largest variety first, by trying each size at the first free
 * cell. Spreading sizes by share, as below, needs more tiles than this to work with.
 */
function* handful(cells, count, random, work) {
  const order = [...cells.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  const free = new Map(cells);
  const placed = [];
  const budget = { left: 40000 };
  let widest = 1;
  for (const c of order) while (fits(free, c.x, c.y, widest + 1)) widest++;
  function* place(from) {
    if (!free.size) { if (placed.length === count) yield [...placed]; return; }
    const left = count - placed.length;
    if (left <= 0 || left > free.size || left * widest ** 2 < free.size || budget.left-- <= 0 || work.left <= 0) return;
    let i = from;
    while (!free.has(key(order[i].x, order[i].y))) i++;
    const { x, y } = order[i];
    let most = 1;
    while (fits(free, x, y, most + 1)) most++;
    work.left -= most ** 3 * 2;
    const sizes = Array.from({ length: most }, (_, n) => n + 1).map((s) => ({ s, at: random() - s / most })).sort((a, b) => a.at - b.at);
    for (const { s } of sizes) {
      const taken = [];
      for (let j = 0; j < s; j++) for (let k = 0; k < s; k++) { const id = key(x + k, y + j); taken.push([id, free.get(id)]); free.delete(id); }
      placed.push({ x, y, s });
      yield* place(i);
      placed.pop();
      for (const [id, c] of taken) free.set(id, c);
    }
  }
  yield* place(0);
}

/** The work one poster may spend on packing, shared by every grid and seed it tries: a few seconds. */
export const WORK = 2.5e7;

/**
 * Up to nine packings of `count` squares; the caller colours them in order. Each failure packs the big tiles tighter.
 * Once they are tight, a failure also rules out what did not fit: too few single cells for a ragged edge, or too many
 * of a large size.
 */
export function* packings(cells, count, seed, work = { left: WORK }, tries = 240) {
  if (count <= FEW) {
    let n = 0;
    for (const tiles of handful(cells, count, rng(seed * 7919), work)) { yield tiles; if (++n === 9) return; }
    return;
  }
  let list = mixes(count, cells.size);
  let tight = 0;
  let good = 0;
  for (let i = 0; i < tries && list.length && work.left > 0; i++) {
    const mix = list[i % Math.min(list.length, 6)];
    const result = attempt(cells, mix, rng(seed * 7919 + i), tight, work);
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
