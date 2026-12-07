import type { Starter } from '../types';

/**
 * Ready-made island: one favour per resident (resident ids match defaults.ts).
 *
 * Each entry becomes a DRAFT stage made from that type's template, already
 * placed in this style. Swap in your own photos, jokes and answers, then flip
 * them live. `checkpoint: true` starts a new section.
 */
export const starters: Starter[] = [
  {
    id: 'island-friends',
    label: 'Island of favours',
    description: 'Eight residents, eight favours: matchmaking, a Santa mix-up, an itchy lineup, glowing-microbe catching, a Connections board, a mini crossword, a coin-flip streak and a find-the-stowaway photo hunt. Each one builds something on the island.',
    stages: [
      { type: 'match', template: 'matchmaker', title: 'Love is in the air', placement: { residentId: 'biscuit', request: 'Valentine’s Day is coming and EVERYONE on this island is single. Will you play matchmaker?', thanks: 'Look at them all! I’m going to cry.', build: 'garden' } },
      { type: 'match', template: 'santa', title: 'Santa’s mix-up', placement: { residentId: 'mayor', request: 'As mayor, I hereby declare an emergency: Santa dropped the sack and the tags fell off!', thanks: 'Christmas is saved. I’ll take full credit at the next town meeting.', build: 'statue' } },
      { type: 'lineup', template: 'itchy', title: 'Something’s going around', placement: { residentId: 'gus', request: 'Somebody gave me… something. Help me find who keeps scratching.', thanks: 'Mystery solved. We will never speak of this.', build: 'hottub' } },
      { type: 'catch', template: 'astrophage', title: 'Glowing friends', placement: { residentId: 'pepper', request: 'My glowing space microbes escaped! Can you catch them before they drift off?', thanks: 'They’re back in their jar. Look how happy they are!', build: 'rocket' } },
      { type: 'connections', template: 'blank', title: 'Reginald’s riddle', placement: { residentId: 'reggie', request: 'A knight never asks for help. But this puzzle is… delegated to you.', thanks: 'I would have got it. Eventually. Probably.', build: 'flag' } },
      { type: 'crossword', template: 'mini', title: 'The morning crossword', placement: { residentId: 'doris', request: 'I’m stuck on my crossword and the fog won’t knit itself. Would you finish it?', thanks: 'In pen, too! You’re a marvel.', build: 'bench' } },
      { type: 'coinflip', template: '', title: 'Heads or tails', placement: { residentId: 'luna', request: 'I bet my headphones on a coin flip. Several coin flips. Win them back?', thanks: 'The ocean’s album sounds even better now.', build: 'fountain' } },
      { type: 'hotspot', template: 'sahur', title: 'Who’s that?', placement: { residentId: 'crumpet', request: 'There’s a stowaway in my photos and I can’t find him anywhere!', thanks: 'Found him! He was in my boat the whole time.', build: 'lighthouse' } },
    ],
  },
];
