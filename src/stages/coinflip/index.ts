import { Coins } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';
import { expectedFlips, summarize } from './odds';

export interface CoinPublic {
  body: string;
  streak: number;
}

export interface CoinSecret {
  minIntervalMs: number;
}

export interface CoinView {
  target: number;
  /** This player's own streak. */
  streak: number;
  /** The team's best streak so far. */
  best: number;
  minIntervalMs: number;
}

export default defineStage<CoinPublic, CoinSecret, CoinView>({
  type: 'coinflip',
  label: 'Coin flip streak',
  description: 'Call heads or tails. The server flips. Get the call right N times in a row — one miss resets the streak.',
  icon: Coins,
  hue: 45,
  category: 'action',
  order: 7,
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
  coop: 'Both can flip at once — each keeps their own streak, and either one reaching it wins.',
  estimate({ public: p, secret: s }) {
    // At a natural pace of about one flip per (spacing + reaction) — ~30 a minute by default.
    const perMin = Math.min(60_000 / Math.max(200, s.minIntervalMs ?? 900), 60_000 / ((s.minIntervalMs ?? 900) + 1100));
    const o = summarize(Math.max(1, p.streak));
    return { minutes: o.p50 / perMin, high: o.p90 / perMin, splittable: true, basis: `luck: ~${Math.round(o.expected).toLocaleString('en-US')} flips` };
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
