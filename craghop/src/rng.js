/**
 * Deterministic SplitMix64 PRNG using BigInt so seeds produce identical sequences
 * across JS engines and versions (per procedural-gen skill).
 */

const MASK64 = (1n << 64n) - 1n;
const C_ADD = 0x9e3779b97f4a7c15n;
const C_MUL1 = 0xbf58476d1ce4e5b9n;
const C_MUL2 = 0x94d049bb133111ebn;

export class SplitMix64 {
  constructor(seed = 0) {
    this.state = BigInt(seed) & MASK64;
  }

  nextU64() {
    this.state = (this.state + C_ADD) & MASK64;
    let z = this.state;
    z = ((z ^ (z >> 30n)) * C_MUL1) & MASK64;
    z = ((z ^ (z >> 27n)) * C_MUL2) & MASK64;
    return (z ^ (z >> 31n)) & MASK64;
  }

  /** Uniform float in [0, 1) with 53-bit precision. */
  nextFloat() {
    return Number(this.nextU64() >> 11n) / 9007199254740992;
  }

  range(min, max) {
    return min + (max - min) * this.nextFloat();
  }

  /** Uniform integer in [0, n) without modulo bias. */
  below(n) {
    if (!Number.isInteger(n) || n <= 0) {
      throw new RangeError('below(n) requires a positive integer');
    }
    const bn = BigInt(n);
    const limit = MASK64 - ((MASK64 + 1n) % bn);
    let x = this.nextU64();
    while (x > limit) x = this.nextU64();
    return Number(x % bn);
  }

  int(min, maxInclusive) {
    return min + this.below(maxInclusive - min + 1);
  }

  pick(list) {
    return list[this.below(list.length)];
  }

  /** Derive an independent child PRNG stream so adding rolls in one system never shifts others. */
  fork(salt = 1) {
    const mixed = (this.nextU64() ^ (BigInt(salt) * C_ADD)) & MASK64;
    return new SplitMix64(mixed);
  }
}

/** Hash a string seed (e.g., '2026-12-29') into a stable unsigned 64-bit BigInt. */
export function hashSeedString(str) {
  let h = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  const input = String(str);
  for (let i = 0; i < input.length; i += 1) {
    h ^= BigInt(input.charCodeAt(i));
    h = (h * prime) & MASK64;
  }
  return h;
}

export function todaySeedString(date = new Date()) {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
