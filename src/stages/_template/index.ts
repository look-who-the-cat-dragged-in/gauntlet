/**
 * Stage type: skeleton
 * Made from src/stages/_template (`npm run new:stage <type>` makes another).
 *
 * A complete, working example: the player types a secret word; the server
 * checks it, rate-limits guesses and reveals a hint after a few misses.
 * Edit it into your own type rather than starting from nothing.
 *
 * Contract: src/stages/types.ts · Guide: docs/PLUGINS.md
 */
import { KeyRound } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/* ---------- Config shapes ---------- */

/** Sent to players (via view_skeleton). Never put an answer here. */
export interface SkeletonPublic {
  /** Shown under the instructions. Supports tokens like {player}. */
  prompt: string;
  /** Revealed after `hintAfter` wrong guesses by the team. */
  hint: string;
  hintAfter: number;
}

/** Server-only. The editor sees it; players never do. */
export interface SkeletonSecret {
  answer: string;
  /** Guesses per minute for the team; null = the site default. */
  attemptsPerMinute?: number | null;
}

/** What view_skeleton returns (the Player's `view` prop). */
export interface SkeletonView {
  prompt: string;
  /** Null until the team has earned it. */
  hint: string | null;
  wrong: number;
}

/* ---------- Module ---------- */

export default defineStage<SkeletonPublic, SkeletonSecret, SkeletonView>({
  type: 'skeleton',
  label: 'Skeleton',
  description: 'Type the secret word. A hint appears after a few wrong guesses. (Template — describe your type here in a sentence or two.)',
  icon: KeyRound,
  hue: 200,
  category: 'words',
  order: 100,
  version: '0.1.0',
  author: 'Your name',

  chrome: 'standard', // the host shows the title and instructions above the stage
  width: 'narrow',
  hasBody: true, // the editor shows the shared "Instructions" field

  templates: [
    {
      id: 'basic',
      label: 'Secret word',
      description: 'One word, one hint.',
      title: 'The secret word',
      config: () => ({
        public: { prompt: 'What’s the password, {player}?', hint: 'It rhymes with “sword”.', hintAfter: 3 },
        secret: { answer: 'board', attemptsPerMinute: null },
      }),
    },
  ],

  // Lazy so the player app only downloads this type's UI when it's used.
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),

  summarize({ secret }) {
    return secret.answer ? `Answer: ${secret.answer}` : 'No answer yet';
  },
  issues({ secret }) {
    return secret.answer?.trim() ? [] : ['Set an answer.'];
  },
  describeLive(live) {
    // `live` is whatever live_skeleton returns.
    return [
      { label: 'Wrong guesses', value: String(live?.wrong ?? 0) },
      { label: 'Last guess', value: live?.last ?? '—' },
    ];
  },
  estimate() {
    return { minutes: 2, rough: true, basis: 'a single guess-the-word' };
  },
  coop: 'Guesses are shared by the team, and so is the hint.',
});
