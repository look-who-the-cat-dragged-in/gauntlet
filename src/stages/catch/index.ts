import { Sparkles } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Catch — glowing specks blink in and out of existence; tap them before they
 * vanish. Catch enough before time's up. Optional decoys cost you a point.
 * (Out of the box: collecting a certain sun-eating microbe for a certain
 * stranded astronaut, but the names are yours to change.)
 */
export interface CatchPublic {
  body: string;
  itemName: string;
  decoyName: string;
  target: number;
  seconds: number;
  /** 1 (slow, long-lived) – 5 (fast blinks). */
  speed: number;
  decoys: boolean;
  /** Colour of the good specks. */
  color: string;
}

export interface CatchView extends CatchPublic {
  best: number;
  run: { seed: number } | null;
}

export default defineStage<CatchPublic, Record<string, never>, CatchView>({
  type: 'catch',
  label: 'Catch',
  description: 'Glowing specks blink in and out — tap them before they vanish and collect enough before time’s up. Decoys optional.',
  icon: Sparkles,
  hue: 40,
  category: 'action',
  order: 2,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Each of you plays your own round — the first to hit the target solves it.',
  templates: [
    {
      id: 'astrophage',
      label: 'Collect the astrophage',
      description: 'Catch 30 glowing microbes in 40 seconds. Avoid the dust.',
      title: 'Fuel for the ship',
      config: () => ({
        public: {
          body: 'The ship needs fuel and the only fuel around is **glowing microbes**. Collect enough before you drift any further. Don’t grab the grey dust.',
          itemName: 'astrophage',
          decoyName: 'space dust',
          target: 30,
          seconds: 40,
          speed: 2,
          decoys: true,
          color: '#ffb43a',
        },
        secret: {},
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.target} ${p.itemName} in ${p.seconds}s · speed ${p.speed}${p.decoys ? ' · decoys' : ''}`;
  },
  describeLive(live: { best?: number }) {
    return [{ label: 'Best score', value: String(live.best ?? 0) }];
  },
  estimate({ public: p }) {
    return { minutes: ((p.seconds ?? 40) / 60) * 3 + 1, high: ((p.seconds ?? 40) / 60) * 8 + 2, basis: 'a few timed rounds' };
  },
});
