/**
 * Circle scoring — a line-for-line mirror of `game.circle_score` in
 * ./server.sql. The server's number is the one that counts; this copy powers
 * the live readout while drawing and the editor's "try it" pad.
 *
 * Keep the two in step: tests/newstages.test.ts compares them on random strokes.
 */

export type CircleReason = 'too_short' | 'too_long' | 'bad_points' | 'too_small' | 'not_closed' | 'too_many_loops';

export interface CircleScore {
  score: number;
  reason: CircleReason | null;
  wobble?: number;
  turns?: number;
  gap?: number;
  radius?: number;
}

const round = (v: number, dp: number) => {
  const f = 10 ** dp;
  // Postgres rounds numeric half away from zero; Math.round rounds half up. Same for v ≥ 0.
  return Math.sign(v) * Math.round(Math.abs(v) * f) / f;
};

export function circleScore(points: readonly (readonly [number, number])[]): CircleScore {
  const n = points.length;
  if (n < 16) return { score: 0, reason: 'too_short' };
  if (n > 4000) return { score: 0, reason: 'too_long' };
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  if ([...xs, ...ys].some((v) => !Number.isFinite(v) || Math.abs(v) > 100000)) return { score: 0, reason: 'bad_points' };

  // Centre: length-weighted mean of segment midpoints.
  let L = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const dy = ys[i + 1] - ys[i];
    const l = Math.sqrt(dx * dx + dy * dy);
    L += l;
    cx += (l * (xs[i] + xs[i + 1])) / 2;
    cy += (l * (ys[i] + ys[i + 1])) / 2;
  }
  if (L < 1) return { score: 0, reason: 'too_short' };
  cx /= L;
  cy /= L;

  // Mean radius.
  let R = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const dy = ys[i + 1] - ys[i];
    const l = Math.sqrt(dx * dx + dy * dy);
    const rm = Math.sqrt(((xs[i] + xs[i + 1]) / 2 - cx) ** 2 + ((ys[i] + ys[i + 1]) / 2 - cy) ** 2);
    R += l * rm;
  }
  R /= L;
  if (R < 25) return { score: 0, reason: 'too_small', radius: round(R, 1) };

  // Wobble and how far round the centre the stroke went.
  let dev = 0;
  let sweep = 0;
  for (let i = 0; i < n - 1; i++) {
    const dx = xs[i + 1] - xs[i];
    const dy = ys[i + 1] - ys[i];
    const l = Math.sqrt(dx * dx + dy * dy);
    const rm = Math.sqrt(((xs[i] + xs[i + 1]) / 2 - cx) ** 2 + ((ys[i] + ys[i + 1]) / 2 - cy) ** 2);
    dev += l * Math.abs(rm - R);
    let da = Math.atan2(ys[i + 1] - cy, xs[i + 1] - cx) - Math.atan2(ys[i] - cy, xs[i] - cx);
    if (da > Math.PI) da -= 2 * Math.PI;
    else if (da <= -Math.PI) da += 2 * Math.PI;
    sweep += da;
  }
  dev = dev / L / R;
  const turns = Math.abs(sweep) / (2 * Math.PI);
  const gap = Math.sqrt((xs[n - 1] - xs[0]) ** 2 + (ys[n - 1] - ys[0]) ** 2) / R;

  if (turns < 0.92 || gap > 0.6) return { score: 0, reason: 'not_closed', turns: round(turns, 3), gap: round(gap, 3) };
  if (turns > 1.3) return { score: 0, reason: 'too_many_loops', turns: round(turns, 3) };

  const raw = 100 * (1 - 3 * dev - 0.25 * gap - 0.5 * Math.max(0, turns - 1.08));
  return {
    score: round(Math.max(0, Math.min(100, raw)), 1),
    reason: null,
    wobble: round(dev, 4),
    turns: round(turns, 3),
    gap: round(gap, 3),
    radius: round(R, 1),
  };
}

export const REASON_COPY: Record<CircleReason, string> = {
  too_short: 'Keep going — draw the whole circle in one stroke.',
  too_long: 'That stroke went on a bit. One loop is plenty.',
  bad_points: 'That didn’t register. Try again.',
  too_small: 'Bigger. Use the space.',
  not_closed: 'Close the loop — end where you started.',
  too_many_loops: 'One lap, not a spirograph.',
};

/** A little commentary for the score, because the original game had opinions too. */
export function verdict(score: number): string {
  if (score >= 99.5) return 'Are you a compass? 🦆'; // easter egg: the duck approves
  if (score >= 97) return 'Unreal.';
  if (score >= 93) return 'Very nearly perfect.';
  if (score >= 88) return 'Getting round to it.';
  if (score >= 80) return 'Circle-ish.';
  if (score >= 60) return 'An egg, maybe.';
  return 'Abstract art.';
}
