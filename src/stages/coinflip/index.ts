import { Coins } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../types';
import { expectedFlips } from './odds';

export interface CoinPublic {
  body: string;
  streak: number;
}

export interface CoinSecret {
  minIntervalMs: number;
}

export interface CoinView {
  target: number;
  streak: number;
  minIntervalMs: number;
}

export default defineStage<CoinPublic, CoinSecret, CoinView>({
  type: 'coinflip',
  label: 'Coin flip streak',
  description: 'Call heads or tails. The server flips. Get the call right N times in a row — one miss resets the streak.',
  icon: Coins,
  hue: 45,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    {
      id: 'streak',
      label: 'Coin flip streak',
      description: 'Pure patience. You choose the streak length; the calculator shows what that means.',
      title: 'Call it',
      config: () => ({
        public: { body: 'Call it right enough times in a row. One miss and you start over.', streak: 10 },
        secret: { minIntervalMs: 900 },
      }),
    },
  ],
  describeLive(live: { streak?: number; best?: number; flips?: number }) {
    return [
      { label: 'Streak', value: String(live.streak ?? 0) },
      { label: 'Best', value: String(live.best ?? 0) },
      { label: 'Flips', value: (live.flips ?? 0).toLocaleString('en-US') },
    ];
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.streak} in a row · ~${Math.round(expectedFlips(p.streak)).toLocaleString('en-US')} flips expected`;
  },
  issues({ public: p }) {
    return p.streak >= 1 ? [] : ['Streak must be at least 1.'];
  },
});
