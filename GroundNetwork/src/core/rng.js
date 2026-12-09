/* ============================================================================
   GroundNetwork/src/core/rng.js
   Deterministic PRNG + small hash helpers.

   Everything in the ground network is seed-driven so that a level is
   byte-for-byte reproducible: same seed + same config => same roads,
   same junctions, same paving joints, same cracks.
   ==========================================================================*/

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Rng {
  constructor(seed) {
    this.seed = seed >>> 0;
    this.next = mulberry32(this.seed);
  }

  /** uniform in [a, b) */
  range(a, b) {
    return a + (b - a) * this.next();
  }

  /** integer in [a, b] inclusive */
  int(a, b) {
    return a + Math.floor(this.next() * (b - a + 1));
  }

  pick(list) {
    return list[Math.floor(this.next() * list.length) % list.length];
  }

  chance(p) {
    return this.next() < p;
  }

  /** signed unit-ish value in [-1, 1) */
  signed() {
    return this.next() * 2 - 1;
  }

  /** normal-ish distribution, mean 0, sd ~1 (sum of 4 uniforms) */
  gauss() {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.7320508;
  }

  /** stable sub-stream so one system's draws cannot shift another's */
  fork(salt) {
    return new Rng(hash2(this.seed, salt));
  }
}

export function hash2(a, b) {
  let h = (a ^ 0x9E3779B9) >>> 0;
  h = Math.imul(h ^ (b + 0x85EBCA6B), 0xC2B2AE35) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2545F491) >>> 0;
  h ^= h >>> 13;
  return h >>> 0;
}

export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}
