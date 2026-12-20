/**
 * Seeded deterministic PRNG (Mulberry32).
 * Produces reproducible floats in [0, 1) given an integer state.
 */
export function nextRandom(state: { value: number }): number {
  let t = (state.value += 0x6d2b79f5);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randomRange(state: { value: number }, min: number, max: number): number {
  return min + (max - min) * nextRandom(state);
}

export function randomInt(state: { value: number }, min: number, max: number): number {
  return Math.floor(randomRange(state, min, max + 1));
}

export function hashSeed(input: number | string): number {
  if (typeof input === 'number' && Number.isFinite(input)) {
    return (Math.floor(input) >>> 0) || 1337;
  }
  const str = String(input);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) || 1337;
}
