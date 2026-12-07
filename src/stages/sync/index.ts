import { Users } from 'lucide-react';
import { lazy } from 'react';
import { fmtDuration } from '../../lib/format';
import { defineStage } from '../../sdk/define';
import { syncOdds } from './odds';

/**
 * In sync — the co-op one. Everyone on the team presses their own button at
 * the same moment (within `toleranceMs`), `rounds` times in a row. Forces
 * both players to be signed in and on it together.
 */
export interface SyncPublic {
  body: string;
  toleranceMs: number;
  rounds: number;
  label: string;
}

export interface SyncSecret {
  windowMs: number;
}

export interface SyncMember {
  id: string;
  name: string;
  me: boolean;
  here: boolean;
  pressed: boolean;
}

export interface SyncLast {
  spread: number;
  ok: boolean;
  at: number;
  order: { id: string; name: string; offset: number }[];
}

export interface SyncView {
  body: string;
  toleranceMs: number;
  rounds: number;
  label: string;
  windowMs: number;
  streak: number;
  best: number;
  seq: number;
  last: SyncLast | null;
  members: SyncMember[];
  serverNow: number;
}

export default defineStage<SyncPublic, SyncSecret, SyncView>({
  type: 'sync',
  label: 'In sync',
  description: 'Everyone on the team presses their button at exactly the same moment — within a tolerance you set. Needs both of them, together.',
  icon: Users,
  hue: 290,
  category: 'action',
  order: 8,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'Needs every teammate on it at the same time.',
  templates: [
    {
      id: 'tenth',
      label: 'Within a tenth of a second',
      description: 'Press together within 100 ms. Count it down out loud.',
      title: 'In sync',
      config: () => ({
        public: {
          body: 'Both of you, at the same moment. Not roughly the same moment. **The same moment.**',
          toleranceMs: 100,
          rounds: 1,
          label: 'Now',
        },
        secret: { windowMs: 4000 },
      }),
    },
    {
      id: 'hivemind',
      label: 'Hive mind',
      description: 'Three in a row within 60 ms. Genuinely hard.',
      title: 'Hive mind',
      config: () => ({
        public: { body: 'Three times in a row. If one of you blinks, start again.', toleranceMs: 60, rounds: 3, label: 'Now' },
        secret: { windowMs: 4000 },
      }),
    },
  ],
  describeLive(live: { streak?: number; best?: number; rounds?: number; lastSpread?: number | null }) {
    const facts = [
      { label: 'Streak', value: String(live.streak ?? 0) },
      { label: 'Tries', value: String(live.rounds ?? 0) },
    ];
    if (live.lastSpread != null) facts.push({ label: 'Last', value: `${live.lastSpread} ms` });
    return facts;
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `Within ${p.toleranceMs} ms${p.rounds > 1 ? ` · ${p.rounds} in a row` : ''} · ~${fmtDuration(syncOdds(p.toleranceMs, p.rounds).minutes * 60)}`;
  },
  issues({ public: p }) {
    return p.toleranceMs >= 1 && p.rounds >= 1 ? [] : ['Set a tolerance and number of rounds.'];
  },
  estimate({ public: p }) {
    const o = syncOdds(p.toleranceMs, p.rounds);
    return { minutes: o.minutes, high: o.highMinutes, everyone: true, basis: `${Math.round(o.chance * 100)}% chance per try (model)` };
  },
});
