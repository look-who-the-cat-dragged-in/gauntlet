export interface CrackOdds {
  combos: number;
  guessesPerWindow: number;
  coverage: number;
  /** Expected seconds until cracked when guessing systematically (no repeats within a window). */
  expectedSeconds: number;
  windowsExpected: number;
}

/**
 * Systematic guessing: within one window the player tries distinct codes at
 * `perMin`. If they can cover every code, it's found halfway through on
 * average; otherwise each window is an independent `coverage` chance.
 */
export function crackOdds(digits: number, windowSeconds: number, perMin: number): CrackOdds {
  const combos = 10 ** digits;
  const guessesPerWindow = Math.max(0, Math.floor((perMin * windowSeconds) / 60));
  const coverage = Math.min(1, guessesPerWindow / combos);
  if (coverage >= 1) {
    const seconds = (combos / 2 / perMin) * 60;
    return { combos, guessesPerWindow, coverage, expectedSeconds: seconds, windowsExpected: 1 };
  }
  if (coverage <= 0) return { combos, guessesPerWindow, coverage, expectedSeconds: Infinity, windowsExpected: Infinity };
  const windowsExpected = 1 / coverage;
  // Failed windows are spent in full; the successful one ends halfway on average.
  const expectedSeconds = (windowsExpected - 1) * windowSeconds + windowSeconds * 0.5;
  return { combos, guessesPerWindow, coverage, expectedSeconds, windowsExpected };
}

export const DURATION_UNITS = [
  { id: 's', label: 'seconds', seconds: 1 },
  { id: 'm', label: 'minutes', seconds: 60 },
  { id: 'h', label: 'hours', seconds: 3600 },
  { id: 'd', label: 'days', seconds: 86400 },
] as const;

export type UnitId = (typeof DURATION_UNITS)[number]['id'];

export function bestUnit(seconds: number): { value: number; unit: UnitId } {
  for (const u of [...DURATION_UNITS].reverse()) {
    if (seconds >= u.seconds && seconds % u.seconds === 0) return { value: seconds / u.seconds, unit: u.id };
  }
  return { value: seconds, unit: 's' };
}
