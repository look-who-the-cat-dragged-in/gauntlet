import { HeartHandshake } from 'lucide-react';
import { lazy } from 'react';
import type { AvatarLook } from '../../themes/avatar/look';
import type { MediaItem } from '../shared/media';
import { defineStage } from '../../sdk/define';

/**
 * Match-up — pair everything on the left with something on the right.
 * Matchmaker ("Valentine’s Day is coming and everyone’s still single"),
 * Santa's mix-up ("whose present is whose?"), quote-to-person, and so on.
 * The right pairs stay on the server; players learn how many they got.
 */
export interface MatchCard {
  id: string;
  label: string;
  /** A hint under the name ("Loves long walks to the fridge"). */
  note: string;
  image: MediaItem | null;
  /** Optional little person drawn instead of a photo (e.g. an island resident). */
  look?: AvatarLook | null;
}

export interface MatchPublic {
  body: string;
  leftTitle: string;
  rightTitle: string;
  left: MatchCard[];
  right: MatchCard[];
  feedback: 'count' | 'pairs';
  /** Word for a finished pair in the UI ("couple", "delivery"). */
  pairWord: string;
}

export interface MatchSecret {
  /** left id → right id. */
  pairs: Record<string, string>;
  attemptsPerMinute?: number | null;
}

export interface MatchView extends Omit<MatchPublic, 'right'> {
  right: MatchCard[];
  best: number;
  tries: number;
}

const card = (id: string, label: string, note = ''): MatchCard => ({ id, label, note, image: null, look: null });

export default defineStage<MatchPublic, MatchSecret, MatchView>({
  type: 'match',
  label: 'Match-up',
  description: 'Pair each thing on the left with one on the right: couples, gifts to people, quotes to who said them… Cards can show photos or characters lent by the puzzle’s style.',
  icon: HeartHandshake,
  hue: 330,
  category: 'logic',
  order: 2,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Talk it through — one submission counts for the team.',
  templates: [
    {
      id: 'matchmaker',
      label: 'Matchmaker',
      description: 'Valentine’s Day is coming and everybody is still single. Make the couples.',
      title: 'Love is in the air',
      config: () => ({
        public: {
          body: 'Valentine’s Day is coming up and **everyone is still single**. Play matchmaker — every heart has exactly one match.',
          leftTitle: 'Lonely hearts',
          rightTitle: 'Their perfect match',
          left: [card('l1', 'Person A', 'Hint about them'), card('l2', 'Person B', ''), card('l3', 'Person C', ''), card('l4', 'Person D', '')],
          right: [card('r1', 'Match 1', ''), card('r2', 'Match 2', ''), card('r3', 'Match 3', ''), card('r4', 'Match 4', '')],
          feedback: 'count',
          pairWord: 'couple',
        },
        secret: { pairs: { l1: 'r1', l2: 'r2', l3: 'r3', l4: 'r4' }, attemptsPerMinute: 3 },
      }),
    },
    {
      id: 'santa',
      label: 'Santa’s mix-up',
      description: 'The presents got muddled. Who gets what?',
      title: 'Santa’s mix-up',
      config: () => ({
        public: {
          body: 'Santa dropped the sack and **all the tags fell off**. Get every present to the right person before Christmas morning.',
          leftTitle: 'Who',
          rightTitle: 'Which present',
          left: [card('l1', 'Someone', 'Has been asking for this all year'), card('l2', 'Someone else', ''), card('l3', 'Another person', '')],
          right: [card('r1', '🎁 A present', ''), card('r2', '🎁 Another present', ''), card('r3', '🎁 A third present', '')],
          feedback: 'count',
          pairWord: 'delivery',
        },
        secret: { pairs: { l1: 'r1', l2: 'r2', l3: 'r3' }, attemptsPerMinute: 3 },
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.left?.length ?? 0} pairs · ${p.feedback === 'pairs' ? 'marks each' : 'count only'}`;
  },
  issues({ public: p, secret: s }) {
    const out: string[] = [];
    if ((p.left?.length ?? 0) < 2) out.push('Add at least two pairs.');
    if (p.left?.some((l) => !s.pairs?.[l.id] || !p.right.some((r) => r.id === s.pairs[l.id]))) out.push('Every left card needs its match.');
    return out;
  },
  describeLive(live: { best?: number; tries?: number; total?: number }) {
    return [
      { label: 'Best', value: `${live.best ?? 0}/${live.total ?? '?'}` },
      { label: 'Tries', value: String(live.tries ?? 0) },
    ];
  },
  estimate({ public: p }) {
    const n = p.left?.length ?? 4;
    return { minutes: 1.5 + n * 0.8, high: 3 + n * 1.6, rough: true, basis: `${n} pairs` };
  },
});
