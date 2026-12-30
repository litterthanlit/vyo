export const sum = (list) => list.reduce((a, b) => a + b, 0);
export const key = (x, y) => `${x},${y}`;
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Two squares `{ x, y, s }` that share part of an edge. A shared corner does not count. */
export const touching = (a, b) =>
  ((a.x + a.s === b.x || b.x + b.s === a.x) && a.y < b.y + b.s && b.y < a.y + a.s) ||
  ((a.y + a.s === b.y || b.y + b.s === a.y) && a.x < b.x + b.s && b.x < a.x + a.s);
/** The poster cannot be drawn as asked; the message is one sentence that says what to change. */
export class TilesFailure extends Error {}
