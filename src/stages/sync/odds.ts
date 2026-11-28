/**
 * How hard is "press at the same time"? A model, not gospel:
 *   two people counting down together on their own phones land with a
 *   difference that's roughly normal with σ ≈ 90 ms (human timing plus the
 *   clock-sync error). A round is "in sync" when |difference| ≤ tolerance.
 * Each try (count down, press, read the result) takes about 12 seconds.
 */
export const SIGMA_MS = 90;
export const SECONDS_PER_TRY = 12;

/** Error function (Abramowitz & Stegun 7.1.26, |error| < 1.5e-7). */
export function erf(x: number): number {
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-ax * ax);
  return sign * y;
}

/** Chance one round is within the tolerance. */
export function roundChance(toleranceMs: number, sigma = SIGMA_MS): number {
  return erf(toleranceMs / (sigma * Math.SQRT2));
}

/** Expected tries to get `rounds` successes in a row, each with chance p. */
export function expectedTries(p: number, rounds: number): number {
  if (p <= 0) return Infinity;
  if (p >= 1) return rounds;
  return (1 - p ** rounds) / ((1 - p) * p ** rounds);
}

export interface SyncOdds {
  chance: number;
  tries: number;
  minutes: number;
  highMinutes: number;
}

export function syncOdds(toleranceMs: number, rounds: number): SyncOdds {
  const chance = roundChance(toleranceMs);
  const tries = expectedTries(chance, Math.max(1, rounds));
  const minutes = 1 + (tries * SECONDS_PER_TRY) / 60;
  // Waiting for a streak is roughly exponential: the 90th percentile is ≈ 2.3× the mean.
  return { chance, tries, minutes, highMinutes: 1 + (tries * 2.3 * SECONDS_PER_TRY) / 60 };
}
