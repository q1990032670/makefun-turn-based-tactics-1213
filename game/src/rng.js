// Seeded pseudo-random generator (mulberry32). Every battle runs from a seed
// so a map plays the same way twice, and screenshot scenes are deterministic.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  const next = () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    // Integer in [0, n).
    int(n) { return Math.floor(next() * n); },
    // Integer in [lo, hi], inclusive.
    range(lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
    chance(pct) { return next() * 100 < pct; },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    shuffle(list) {
      const out = list.slice();
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
    state() { return a >>> 0; },
  };
}

// Stable per-tile hash for decorative detail (grass tufts, tree placement):
// the same tile always decorates the same way, with no stored state.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
