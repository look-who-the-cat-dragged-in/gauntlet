import { Grid3x3 } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Connections — sixteen words, four hidden groups of four. Pick four that
 * belong together; four mistakes and the board resets. In the style of a
 * certain newspaper's daily game, filled with your own inside jokes.
 */
export interface ConnGroup {
  name: string;
  words: string[];
  /** 0 = easiest (yellow) … 3 = trickiest (purple). */
  level: 0 | 1 | 2 | 3;
}

export interface ConnPublic {
  body: string;
  /** Mistakes allowed before the board resets. */
  mistakes: number;
}

export interface ConnSecret {
  groups: ConnGroup[];
}

export interface ConnView {
  body: string;
  mistakes: number;
  mistakesLeft: number;
  words: string[];
  found: ConnGroup[];
}

export const LEVEL_COLORS = ['#f9df6d', '#a0c35a', '#b0c4ef', '#ba81c5'];

export default defineStage<ConnPublic, ConnSecret, ConnView>({
  type: 'connections',
  label: 'Connections',
  description: 'Sixteen words, four secret groups of four. Find the links — four mistakes and the board resets.',
  icon: Grid3x3,
  hue: 280,
  category: 'words',
  order: 4,
  chrome: 'standard',
  width: 'narrow',
  hasBody: true,
  coop: 'The board and the mistakes are shared — confer before you submit.',
  // Shows the finished board (last group included) until the player taps Continue.
  holdsSolve: true,
  templates: [
    {
      id: 'blank',
      label: 'Your own groups',
      description: 'Four groups of four. Red herrings make it.',
      title: 'Connections',
      config: () => ({
        public: { body: 'Find four groups of four. Careful — some words could go in more than one.', mistakes: 4 },
        secret: {
          groups: [
            { name: 'Things in a Christmas stocking', words: ['ORANGE', 'CANDY CANE', 'SOCKS', 'COAL'], level: 0 },
            { name: '___ tree', words: ['FAMILY', 'PINE', 'SHOE', 'PALM'], level: 1 },
            { name: 'Card games', words: ['SPADES', 'HEARTS', 'SNAP', 'RUMMY'], level: 2 },
            { name: 'Hidden reindeer', words: ['DANCER', 'VIXEN', 'COMET', 'CUPID'], level: 3 },
          ],
        },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ secret: s, public: p }) {
    return `${s.groups?.length ?? 0} groups · ${p.mistakes} mistakes allowed`;
  },
  issues({ secret: s }) {
    const words = (s.groups ?? []).flatMap((g) => g.words.map((w) => w.trim().toUpperCase()));
    const out: string[] = [];
    if ((s.groups ?? []).length !== 4 || s.groups.some((g) => g.words.filter((w) => w.trim()).length !== 4)) out.push('Needs four groups of four words.');
    if (new Set(words).size !== words.length) out.push('Every word must be different.');
    return out;
  },
  describeLive(live: { found?: number[]; mistakes?: number; resets?: number }) {
    return [
      { label: 'Found', value: `${live.found?.length ?? 0}/4` },
      { label: 'Mistakes', value: String(live.mistakes ?? 0) },
      { label: 'Resets', value: String(live.resets ?? 0) },
    ];
  },
  estimate: () => ({ minutes: 6, high: 15, rough: true, basis: 'one Connections board' }),
});
