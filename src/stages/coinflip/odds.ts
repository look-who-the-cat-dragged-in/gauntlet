/**
 * Waiting time for N consecutive correct calls of a fair coin.
 *   P(a given run of N calls is all correct) = 2^-N
 *   E[flips until the first streak of N]    = 2^(N+1) − 2
 * Percentiles come from an exact Markov-chain DP for small N and an
 * exponential approximation (excellent for large N) otherwise.
 */
export function expectedFlips(n: number): number {
  return 2 ** (n + 1) - 2;
}

export function streakChance(n: number): number {
  return 2 ** -n;
}

/** Flips needed to have hit the streak with probability q (0 < q < 1). */
export function flipsForProbability(n: number, q: number): number {
  const mean = expectedFlips(n);
  if (n <= 14) {
    // dist[k] = probability the current streak is k and we haven't finished yet.
    let dist = new Float64Array(n);
    dist[0] = 1;
    let done = 0;
    for (let t = 1; t <= mean * 40 + 100; t++) {
      const next = new Float64Array(n);
      for (let k = 0; k < n; k++) {
        const p = dist[k];
        if (!p) continue;
        next[0] += p / 2;
        if (k + 1 === n) done += p / 2;
        else next[k + 1] += p / 2;
      }
      dist = next;
      if (done >= q) return t;
    }
    return Infinity;
  }
  // The first N flips can't all fail to start a run; shift by N for accuracy.
  return Math.round(n + mean * -Math.log(1 - q));
}

export interface OddsSummary {
  chancePerAttempt: number;
  expected: number;
  p10: number;
  p50: number;
  p90: number;
}

export function summarize(n: number): OddsSummary {
  return {
    chancePerAttempt: streakChance(n),
    expected: expectedFlips(n),
    p10: flipsForProbability(n, 0.1),
    p50: flipsForProbability(n, 0.5),
    p90: flipsForProbability(n, 0.9),
  };
}

export function oneIn(p: number): string {
  const x = 1 / p;
  if (x >= 1e12) return `1 in ${x.toExponential(2)}`;
  return `1 in ${Math.round(x).toLocaleString('en-US')}`;
}
