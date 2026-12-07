import { ScanFace } from 'lucide-react';
import { lazy } from 'react';
import type { AvatarLook } from '../../themes/avatar/look';
import { defineStage } from '../../sdk/define';

/**
 * The lineup — a row of people fidgeting about, and one of them is
 * scratching. Spot the itchy one. Each round is subtler (shorter, rarer
 * scratches, more fidgeting decoys); get `rounds` right in a row.
 * Bring your own island residents as the suspects, or let it make up a crowd.
 */
export interface LineupPublic {
  body: string;
  /** The story ("Someone gave Doris fleas. Who's scratching?"). */
  prompt: string;
  rounds: number;
  size: number;
  /** Optional cast of suspects (e.g. island residents). Otherwise random people. */
  people: { name: string; look: AvatarLook }[];
}

export interface LineupView {
  body: string;
  prompt: string;
  rounds: number;
  size: number;
  people: LineupPublic['people'];
  streak: number;
  lineup: { seed: number; culprit: number } | null;
}

export default defineStage<LineupPublic, Record<string, never>, LineupView>({
  type: 'lineup',
  label: 'The lineup',
  description: 'A row of fidgety people and one of them keeps scratching. Find the itchy one — each round is subtler. Can use the puzzle style’s characters as suspects.',
  icon: ScanFace,
  hue: 120,
  category: 'logic',
  order: 3,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Each of you has your own streak — the first to finish solves it.',
  templates: [
    {
      id: 'itchy',
      label: 'Who’s itchy?',
      description: 'Five rounds of seven suspects.',
      title: 'Something’s going around',
      config: () => ({
        public: {
          body: '',
          prompt: 'Somebody on the island caught *something* and now everyone’s worried. Find the one who keeps **scratching**.',
          rounds: 5,
          size: 7,
          people: [],
        },
        secret: {},
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.rounds} rounds · ${p.size} suspects${p.people?.length ? ` · ${p.people.length} cast` : ''}`;
  },
  describeLive(live: { best?: number }) {
    return [{ label: 'Best streak', value: String(live.best ?? 0) }];
  },
  estimate({ public: p }) {
    return { minutes: (p.rounds ?? 5) * 0.6, high: (p.rounds ?? 5) * 2, basis: `${p.rounds} rounds` };
  },
});
