import { ScanFace } from 'lucide-react';
import { lazy } from 'react';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

/**
 * Not a robot — the famously annoying "select every picture with…" test.
 * Each round is either a grid of separate photos or one photo cut into
 * tiles. Which ones are right is stored server-side, per round, by index.
 */
export type CaptchaMode = 'photos' | 'tiles';

export interface CaptchaRound {
  prompt: string;
  mode: CaptchaMode;
  images: MediaItem[];
  image: MediaItem | null;
  rows: number;
  cols: number;
}

export interface CaptchaPublic {
  body: string;
  checkboxLabel: string;
  resetOnMiss: boolean;
  rounds: CaptchaRound[];
}

export interface CaptchaSecret {
  /** answers[r] = the correct tile/photo indices for round r. */
  answers: number[][];
  attemptsPerMinute?: number | null;
}

export interface CaptchaView {
  body: string;
  checkboxLabel: string;
  rounds: number;
  round: number;
  current: (Omit<CaptchaRound, 'prompt'> & { prompt: string; tiles: number }) | null;
}

export const blankRound = (): CaptchaRound => ({ prompt: 'Select all images with ducks', mode: 'photos', images: [], image: null, rows: 4, cols: 4 });

export const tileCount = (r: CaptchaRound) => (r.mode === 'tiles' ? Math.max(1, r.rows) * Math.max(1, r.cols) : r.images.length);

export default defineStage<CaptchaPublic, CaptchaSecret, CaptchaView>({
  type: 'captcha',
  label: 'Not a robot',
  description: '“Select every picture with…” — a grid of photos, or one photo cut into tiles. Several rounds; optionally a miss sends them back to the start.',
  icon: ScanFace,
  hue: 220,
  category: 'media',
  order: 3,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  templates: [
    {
      id: 'captcha',
      label: 'Prove you’re human',
      description: 'Three rounds of picture picking. Upload your own photos.',
      title: 'Prove you’re human',
      config: () => ({
        public: {
          body: 'Just a quick check before we go any further.',
          checkboxLabel: 'I’m not a robot',
          resetOnMiss: false,
          rounds: [blankRound(), { ...blankRound(), prompt: 'Select every square with a duck', mode: 'tiles' }],
        },
        secret: { answers: [[], []], attemptsPerMinute: 10 },
      }),
    },
  ],
  describeLive(live: { round?: number; rounds?: number }) {
    return [{ label: 'Round', value: `${Math.min((live.round ?? 0) + 1, live.rounds ?? 1)} / ${live.rounds ?? 0}` }];
  },
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    const n = p.rounds?.length ?? 0;
    return `${n} round${n === 1 ? '' : 's'}${p.resetOnMiss ? ' · a miss starts over' : ''}`;
  },
  issues({ public: p }) {
    if (!p.rounds?.length) return ['Add at least one round.'];
    const empty = p.rounds.findIndex((r) => (r.mode === 'tiles' ? !r.image : r.images.length < 2));
    return empty >= 0 ? [`Round ${empty + 1} needs ${p.rounds[empty].mode === 'tiles' ? 'a photo' : 'at least two photos'}.`] : [];
  },
  estimate({ public: p }) {
    const rounds = p.rounds?.length ?? 1;
    return { minutes: rounds * (p.resetOnMiss ? 2 : 1), high: rounds * (p.resetOnMiss ? 5 : 2), basis: `about a minute a round${p.resetOnMiss ? ', more with restarts' : ''}` };
  },
});
