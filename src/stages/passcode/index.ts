import { KeyRound } from 'lucide-react';
import { lazy } from 'react';
import { fmtDuration } from '../../lib/format';
import { defineStage } from '../../sdk/define';
import { crackOdds } from './odds';

export interface PasscodeTier {
  digits: number;
  seconds: number;
}

export interface PasscodePublic {
  body: string;
  mode: 'fixed' | 'choice';
  digits: number;
  intervalSeconds: number;
  tiers: PasscodeTier[];
}

export interface PasscodeSecret {
  attemptsPerMinute: number;
}

export interface PasscodeState {
  mode: 'fixed' | 'choice';
  active: boolean;
  digits: number | null;
  expiresAt: number | null;
  attempts: number;
  tier: number | null;
  tiers: PasscodeTier[];
  serverNow: number;
}

export type PasscodeView = PasscodeState & { body: string };

export default defineStage<PasscodePublic, PasscodeSecret, PasscodeView>({
  type: 'passcode',
  label: 'Passcode',
  description: 'Brute-force a random numeric code before it changes. Fixed length and timer, or let the player pick their odds.',
  icon: KeyRound,
  hue: 160,
  category: 'logic',
  order: 1,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    {
      id: 'fixed',
      label: 'Passcode · fixed',
      description: 'One code of N digits that re-rolls on a schedule you set.',
      title: 'Crack the code',
      config: () => ({
        public: {
          body: 'Somewhere in here is the right code. It changes when the timer runs out.',
          mode: 'fixed',
          digits: 4,
          intervalSeconds: 86400,
          tiers: [],
        },
        secret: { attemptsPerMinute: 30 },
      }),
    },
    {
      id: 'choice',
      label: 'Passcode · choose your odds',
      description: 'The player picks a tier: short codes with little time, or long codes with lots.',
      title: 'Pick your poison',
      config: () => ({
        public: {
          body: 'Choose your lock. Shorter codes, less time. Longer codes, more time.',
          mode: 'choice',
          digits: 4,
          intervalSeconds: 86400,
          tiers: [
            { digits: 2, seconds: 60 },
            { digits: 3, seconds: 300 },
            { digits: 4, seconds: 3600 },
          ],
        },
        secret: { attemptsPerMinute: 30 },
      }),
    },
  ],
  describeLive(live: { mode?: string; active?: boolean; code?: string | null; attempts?: number; expiresAt?: number | null; rounds?: number; digits?: number }, now: number) {
    const facts = [];
    if (live.active && live.code) facts.push({ label: 'Code', value: live.code, secret: true });
    else facts.push({ label: 'Code', value: 'No active round' });
    facts.push({ label: 'Guesses this round', value: (live.attempts ?? 0).toLocaleString('en-US') });
    if (live.active && live.expiresAt) facts.push({ label: live.mode === 'fixed' ? 'Re-rolls in' : 'Round ends in', value: fmtDuration((live.expiresAt - now) / 1000) });
    facts.push({ label: 'Rounds', value: String(live.rounds ?? 0) });
    return facts;
  },
  estimate({ public: p, secret: s }) {
    const perMin = Math.max(1, s.attemptsPerMinute ?? 30);
    const options = p.mode === 'choice' ? p.tiers : [{ digits: p.digits, seconds: p.intervalSeconds }];
    const best = Math.min(...options.map((t) => crackOdds(t.digits, t.seconds, perMin).expectedSeconds));
    if (!Number.isFinite(best)) return { minutes: 100000, basis: 'can’t be cracked at this pace' };
    return { minutes: best / 60, high: (best / 60) * 2.3, basis: `brute force at ${perMin}/min (shared by the team)` };
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p, secret: s }) {
    if (p.mode === 'choice') return `Choice · ${p.tiers.map((t) => `${t.digits}d/${fmtDuration(t.seconds)}`).join(', ')} · ${s.attemptsPerMinute}/min`;
    return `${p.digits} digits · re-rolls every ${fmtDuration(p.intervalSeconds)} · ${s.attemptsPerMinute}/min`;
  },
  issues({ public: p }) {
    if (p.mode === 'choice' && !p.tiers.length) return ['Add at least one tier.'];
    return [];
  },
});
