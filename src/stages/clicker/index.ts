import { MousePointerClick } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';
import type { ClickerSize } from './layout';

export interface ClickerPublic {
  body: string;
  target: number;
  persist: boolean;
  label: string;
  size: ClickerSize;
}

export interface ClickerSecret {
  maxClicksPerSecond: number;
}

export interface ClickerView {
  body: string;
  target: number;
  persist: boolean;
  label: string;
  size: Partial<ClickerSize>;
  /** Team total. */
  count: number;
  /** This player's own clicks. */
  mine: number;
}

export default defineStage<ClickerPublic, ClickerSecret, ClickerView>({
  type: 'clicker',
  label: 'Button marathon',
  description: 'Click a button N times. It jumps somewhere new after every click. Optional random sizes; progress can survive leaving — or not.',
  icon: MousePointerClick,
  hue: 330,
  category: 'action',
  order: 6,
  chrome: 'immersive',
  width: 'wide',
  hasBody: true,
  templates: [
    {
      id: 'marathon',
      label: 'Button marathon',
      description: 'Ten thousand clicks, one moving target.',
      title: 'Click it',
      config: () => ({
        public: {
          body: 'Click the button. Keep clicking.',
          target: 10000,
          persist: true,
          label: 'Click',
          size: { base: 72, vary: false, min: 28, max: 120 },
        },
        secret: { maxClicksPerSecond: 15 },
      }),
    },
  ],
  describeLive(live: { count?: number; sessions?: number; members?: Record<string, number> }, _now, names) {
    const facts = [
      { label: 'Clicks', value: (live.count ?? 0).toLocaleString('en-US') },
      { label: 'Visits', value: String(live.sessions ?? 0) },
    ];
    const split = Object.entries(live.members ?? {});
    if (split.length > 1 && names) facts.push({ label: 'Split', value: split.map(([id, n]) => `${names(id)} ${n.toLocaleString('en-US')}`).join(' · ') });
    return facts;
  },
  coop: 'Both can click at once — the clicks add up.',
  estimate({ public: p }) {
    // A moving button takes ~0.5 s per click to chase; random small sizes slow it down.
    const perSec = p.size?.vary ? 1.6 : 2;
    const minutes = p.target / perSec / 60;
    return { minutes, high: minutes * 1.3, splittable: true, basis: `${p.target.toLocaleString('en-US')} clicks at ~${perSec}/s` };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    const size = p.size.vary ? `${p.size.min}–${p.size.max}px` : `${p.size.base}px`;
    return `${p.target.toLocaleString('en-US')} clicks · ${size} · ${p.persist ? 'progress kept' : 'resets on leave'}`;
  },
  issues({ public: p }) {
    return p.target >= 1 ? [] : ['Target must be at least 1.'];
  },
});
