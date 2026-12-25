/**
 * Deterministic Mulberry32 PRNG for seeded fixtures (AGENTS.md S4).
 * Never use Math.random in components, kits, or fixtures.
 */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function seededRange(rng: () => number, min: number, max: number): number {
  return min + rng() * (max - min);
}

export function seededInt(rng: () => number, min: number, maxInclusive: number): number {
  return Math.floor(seededRange(rng, min, maxInclusive + 1));
}
