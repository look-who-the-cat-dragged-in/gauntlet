import { Coffee } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Espresso — dial in the perfect shot on a home espresso machine. Fill the
 * hopper and the water tank, set the grind, dose, tamp, pull. Every machine
 * (every team) is calibrated differently and the calibration never leaves
 * the server: the gauge and the taste are your only clues. Forgiving on
 * purpose — it's about reading "sour vs bitter", not barista school.
 */
export interface EspressoPublic {
  body: string;
  machineName: string;
  /** Perfect shots needed. */
  shots: number;
  tolerance: 'easy' | 'normal' | 'hard';
}

export interface EspressoView {
  body: string;
  machineName: string;
  shots: number;
  tolerance: EspressoPublic['tolerance'];
  beans: number;
  water: number;
  perfect: number;
  pulled: number;
  last: ShotResult | null;
}

export interface ShotResult {
  grind: number;
  dose: number;
  tamp: number;
  pressure: number;
  seconds: number;
  yieldG: number;
  taste: 'sour' | 'bitter' | 'channeled' | 'perfect' | 'weak' | 'overflow';
  verdict: string;
  perfect: boolean;
}

export const HOPPER_G = 22;
export const TANK_ML = 250;
export const SHOT_ML = 120;

export default defineStage<EspressoPublic, Record<string, never>, EspressoView>({
  type: 'espresso',
  label: 'Espresso',
  description: 'Dial in the perfect shot: fill the beans and water, set the grind, dose and tamp, then pull. The machine’s sweet spot is hidden; the pressure gauge and the taste give it away.',
  icon: Coffee,
  hue: 30,
  category: 'action',
  order: 3,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'You share one machine — one of you grinds while the other refills.',
  templates: [
    {
      id: 'barista',
      label: 'The perfect shot',
      description: 'One perfect shot, normal tolerance.',
      title: 'Morning ritual',
      config: () => ({
        public: {
          body: 'Make me **one perfect espresso**. The needle wants to sit in the espresso zone, and the shot should take about half a minute. Sour means one thing, bitter means another…',
          machineName: 'The Barista 3000',
          shots: 1,
          tolerance: 'normal',
        },
        secret: {},
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.shots} perfect shot${p.shots === 1 ? '' : 's'} · ${p.tolerance}`;
  },
  describeLive(live: { target?: number; pulled?: number; perfect?: number }) {
    return [
      { label: 'Sweet spot', value: live.target != null ? `grind ${live.target}` : 'not set yet', secret: true },
      { label: 'Shots', value: `${live.perfect ?? 0} perfect / ${live.pulled ?? 0}` },
    ];
  },
  estimate({ public: p }) {
    return { minutes: 4 + (p.shots ?? 1) * 2, high: 10 + (p.shots ?? 1) * 4, rough: true, basis: 'a few shots to dial in' };
  },
});
