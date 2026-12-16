import type { Starter } from '../types';

/**
 * Ready-made building: four floors of objects to inspect.
 *
 * Each entry becomes a DRAFT stage made from that type's template, already
 * placed in this style. Swap in your own photos, jokes and answers, then flip
 * them live. `checkpoint: true` starts a new section (a new floor).
 */
export const starters: Starter[] = [
  {
    id: 'escape-house',
    label: 'The locked house',
    description: 'Four floors. Lobby: films in watch order, an ingredient over/under and a Tokyo seat hunt. Study: the rulebook quiz and the manager game. Lab: the espresso machine and a photo hunt. Attic: unload the truck, then a crossword to get out.',
    stages: [
      { type: 'order', template: 'letterboxd', title: 'The diary', placement: { object: 'tv', afterSolve: 'open', label: 'The TV', prompt: 'It’s stuck on a menu of films. A sticky note says: “In the order I watched them.”' } },
      { type: 'overunder', template: 'ingredients', title: 'Read the label', placement: { object: 'fridge', afterSolve: 'open', label: 'The fridge', prompt: 'Padlocked. Taped to the door: “How healthy are we, really? Ten in a row.”' } },
      { type: 'seatfinder', template: 'tokyo', title: 'Party of six', placement: { object: 'painting', afterSolve: 'open', label: 'A photo of a Tokyo train', prompt: 'Something about this photo… remember trying to find six seats?' } },
      { type: 'quiz', template: 'rulebook', title: 'Read the rules', checkpoint: true, placement: { object: 'bookshelf', afterSolve: 'open', label: 'The bookshelf', prompt: 'Every book is the same rulebook. All of them. There’s a quiz tucked in one.' } },
      { type: 'decisions', template: 'manager', title: 'The Manager', placement: { object: 'desk', afterSolve: 'open', label: 'The manager’s desk', prompt: 'A nameplate says “BOSS”. The inbox is overflowing.' } },
      { type: 'espresso', template: 'barista', title: 'Morning ritual', checkpoint: true, placement: { object: 'espresso', afterSolve: 'open', label: 'The espresso machine', prompt: 'A note: “Nobody leaves until I get a decent coffee.”' } },
      { type: 'hotspot', template: 'sahur', title: 'Who’s that?', placement: { object: 'mirror', label: 'A strange mirror', prompt: 'Someone keeps appearing in the reflections of old family photos.' } },
      { type: 'rocks', template: 'quarry', title: 'Saturday at the quarry', checkpoint: true, placement: { object: 'crate', afterSolve: 'remove', label: 'A crate of rocks', prompt: 'The attic door is blocked by a truckload of rocks. You know what to do.' } },
      { type: 'crossword', template: 'mini', title: 'The way out', placement: { object: 'chest', afterSolve: 'open', label: 'The old chest', prompt: 'The key to the front door is inside. The lock is a crossword.' } },
    ],
  },
];
