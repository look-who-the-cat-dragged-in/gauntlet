import type { ThemeId, Placement } from './types';

/**
 * Starter sets: a ready-made list of challenges for a new themed puzzle, so
 * you start from a full island or a full building and edit, rather than from
 * nothing. Every stage is created as a DRAFT from one of its type's
 * templates, already placed in the theme. Swap in your own photos, inside
 * jokes and answers, then flip them live.
 *
 * `checkpoint: true` starts a new section (in the escape room: a new floor).
 */
export interface StarterStage {
  type: string;
  /** Template id within the stage type ('' = its first template). */
  template: string;
  title: string;
  placement: Placement;
  checkpoint?: boolean;
}

export interface Starter {
  id: string;
  label: string;
  description: string;
  stages: StarterStage[];
}

export const STARTERS: Partial<Record<ThemeId, Starter[]>> = {
  island: [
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
  ],
  escape: [
    {
      id: 'escape-house',
      label: 'The locked house',
      description: 'Four floors. Lobby: films in watch order, an ingredient over/under and a Tokyo seat hunt. Study: the rulebook quiz and the manager game. Lab: the espresso machine and a photo hunt. Attic: unload the truck, then a crossword to get out.',
      stages: [
        { type: 'order', template: 'letterboxd', title: 'The diary', placement: { object: 'tv', label: 'The TV', prompt: 'It’s stuck on a menu of films. A sticky note says: “In the order I watched them.”' } },
        { type: 'overunder', template: 'ingredients', title: 'Read the label', placement: { object: 'fridge', label: 'The fridge', prompt: 'Padlocked. Taped to the door: “How healthy are we, really? Ten in a row.”' } },
        { type: 'seatfinder', template: 'tokyo', title: 'Party of six', placement: { object: 'painting', label: 'A photo of a Tokyo train', prompt: 'Something about this photo… remember trying to find six seats?' } },
        { type: 'quiz', template: 'rulebook', title: 'Read the rules', checkpoint: true, placement: { object: 'bookshelf', label: 'The bookshelf', prompt: 'Every book is the same rulebook. All of them. There’s a quiz tucked in one.' } },
        { type: 'decisions', template: 'manager', title: 'The Manager', placement: { object: 'desk', label: 'The manager’s desk', prompt: 'A nameplate says “BOSS”. The inbox is overflowing.' } },
        { type: 'espresso', template: 'barista', title: 'Morning ritual', checkpoint: true, placement: { object: 'espresso', label: 'The espresso machine', prompt: 'A note: “Nobody leaves until I get a decent coffee.”' } },
        { type: 'hotspot', template: 'sahur', title: 'Who’s that?', placement: { object: 'mirror', label: 'A strange mirror', prompt: 'Someone keeps appearing in the reflections of old family photos.' } },
        { type: 'rocks', template: 'quarry', title: 'Saturday at the quarry', checkpoint: true, placement: { object: 'crate', label: 'A crate of rocks', prompt: 'The attic door is blocked by a truckload of rocks. You know what to do.' } },
        { type: 'crossword', template: 'mini', title: 'The way out', placement: { object: 'chest', label: 'The old chest', prompt: 'The key to the front door is inside. The lock is a crossword.' } },
      ],
    },
  ],
};
