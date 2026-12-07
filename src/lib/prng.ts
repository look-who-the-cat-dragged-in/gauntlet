/**
 * Park–Miller "minimal standard" PRNG. All arithmetic stays below 2^53, so
 * JavaScript numbers reproduce PostgreSQL bigint math exactly. Mirrored by
 * `game.pm()` in db/core/10_helpers.sql — do not change one without the other.
 */
export const PM_MODULUS = 2147483647;

export function pm(s: number): number {
  return (s * 48271) % PM_MODULUS;
}

/**
 * Non-linear integer hash into [1, 2^31 - 2]. Park–Miller alone is linear
 * (consecutive inputs give evenly spaced outputs), so xor-shifts are mixed in
 * between rounds. Mirrors `game.hash31` exactly. Input must be ≥ 0.
 */
export function hash31(x: number): number {
  let s = (x % 2147483646) + 1;
  s = pm(s);
  s = ((s ^ (s >>> 13)) % 2147483646) + 1;
  s = pm(s);
  s = ((s ^ (s >>> 7)) % 2147483646) + 1;
  return pm(s);
}

/** Position-addressable random float in (0, 1). Mirrors `game.hash_rand` (alias `game.click_rand`). */
export function hashRand(seed: number, k: number, j: number): number {
  return hash31(seed + k * 7919 + j * 104729) / PM_MODULUS;
}
