import type { Starter } from '../types';

/**
 * A neutral sampler for the classic style: one of several kinds of stage, so
 * a new puzzle has something to edit straight away. Placements are empty —
 * the classic style doesn't place stages anywhere.
 */
export const starters: Starter[] = [
  {
    id: 'classic-sampler',
    label: 'A little of everything',
    description: 'A welcome page, a riddle, a quiz, a Connections board, a mini crossword and a coin-flip streak, with a halfway break.',
    stages: [
      { type: 'page', template: 'welcome', title: 'Welcome', placement: {} },
      { type: 'answer', template: 'riddle', title: 'A riddle', placement: {} },
      { type: 'quiz', template: 'blank', title: 'Pop quiz', placement: {} },
      { type: 'interstitial', template: 'halfway', title: 'Halfway', placement: {}, checkpoint: true },
      { type: 'connections', template: 'blank', title: 'Four groups of four', placement: {} },
      { type: 'crossword', template: 'mini', title: 'Mini crossword', placement: {} },
      { type: 'coinflip', template: '', title: 'Call it', placement: {} },
    ],
  },
];
