// Seeded random numbers (mulberry32): the same seed always deals the same race,
// which is what makes the ?shot= scenes deterministic for screenshots.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A small helper bag around one seeded stream. */
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    range(min, max) { return min + next() * (max - min); },
    int(min, max) { return Math.floor(min + next() * (max - min + 1)); },
    pick(list) { return list[Math.floor(next() * list.length)]; },
    chance(p) { return next() < p; },
  };
}

// A tiny gaussian-ish jitter for scattering scenery without clumping.
export function scatter(rng, count, min, max) {
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const a = rng.range(min, max);
    const b = rng.range(min, max);
    out.push((a + b) / 2);
  }
  return out;
}
