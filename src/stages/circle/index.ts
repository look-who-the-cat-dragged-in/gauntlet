import { Circle } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Perfect circle — draw one circle, freehand, in one stroke. The server
 * scores the stroke (see ./server.sql and ./score.ts); reaching the target
 * solves it. Both teammates can try at once: the first to manage it wins.
 */
export interface CirclePublic {
  body: string;
  targetScore: number;
}

export interface CircleSecret {
  attemptsPerMinute?: number | null;
}

export interface CircleView {
  body: string;
  targetScore: number;
  best: number;
  tries: number;
}

/** Rough minutes for a typical person to hit `target`%, from playtesting freehand circles. */
const CURVE: [number, number][] = [
  [70, 0.5],
  [80, 1],
  [85, 2],
  [90, 4],
  [93, 8],
  [95, 15],
  [97, 40],
  [98, 90],
  [99, 300],
  [100, 100000],
];

export function circleMinutes(target: number): number {
  const t = Math.max(0, Math.min(100, target));
  if (t <= CURVE[0][0]) return CURVE[0][1];
  for (let i = 1; i < CURVE.length; i++) {
    const [x1, y1] = CURVE[i];
    const [x0, y0] = CURVE[i - 1];
    if (t <= x1) {
      // Interpolate on a log scale: each point of accuracy gets steeply harder.
      const f = (t - x0) / (x1 - x0);
      return Math.exp(Math.log(y0) + f * (Math.log(y1) - Math.log(y0)));
    }
  }
  return CURVE[CURVE.length - 1][1];
}

export default defineStage<CirclePublic, CircleSecret, CircleView>({
  type: 'circle',
  label: 'Perfect circle',
  description: 'Draw a circle freehand, in one stroke, and hit the accuracy you set. Scored on the server, so nobody can fake a 100.',
  icon: Circle,
  hue: 180,
  category: 'action',
  order: 5,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Both can try at once — the first to hit the target wins it.',
  templates: [
    {
      id: 'circle',
      label: 'Perfect circle',
      description: 'Score 90% or better. Harder than it sounds.',
      title: 'Draw a perfect circle',
      config: () => ({ public: { body: 'One stroke. No compass. Close the loop.', targetScore: 90 }, secret: { attemptsPerMinute: 20 } }),
    },
  ],
  describeLive(live: { best?: number; tries?: number }) {
    return [
      { label: 'Best', value: `${Number(live.best ?? 0).toFixed(1)}%` },
      { label: 'Tries', value: String(live.tries ?? 0) },
    ];
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `Score ${p.targetScore}% or better`;
  },
  issues({ public: p }) {
    return p.targetScore > 0 && p.targetScore <= 100 ? [] : ['Target must be between 1 and 100.'];
  },
  estimate({ public: p }) {
    const m = circleMinutes(p.targetScore);
    return { minutes: m, high: m * 3, splittable: true, basis: `typical for ${p.targetScore}%` };
  },
});
