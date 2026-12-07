import type { Starter } from '../../sdk/define';

/**
 * Starter sets: each stage is created as a DRAFT from a stage type's template
 * (template '' = that type's first), already placed in this style.
 * Unknown stage types are skipped, so a set can outlive a retired type.
 */
export const starters: Starter[] = [
  {
    id: 'skeleton-basics',
    label: 'Three pinned cards',
    description: 'A riddle, a crossword and a coin flip, each with a note.',
    stages: [
      { type: 'answer', template: 'riddle', title: 'A riddle', placement: { note: 'Found under the door' } },
      { type: 'crossword', template: '', title: 'Crossword', placement: { note: 'Torn from a newspaper' } },
      { type: 'coinflip', template: '', title: 'Call it', placement: { note: 'Feeling lucky?' } },
    ],
  },
];
