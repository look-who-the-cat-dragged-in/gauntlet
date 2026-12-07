import { Armchair } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Seat finder — a busy train car / restaurant / park, people constantly
 * getting up and sitting straight back down. Spot seats the moment they
 * free up and tap them to reserve them for your party, before time runs
 * out. Levels get busier. And sometimes the best seat isn't a seat at all:
 * each level can hide a few "odd spots" (a slab by the trees, a step, a
 * crate) that are always free… if you think to sit there.
 *
 * Every claim is checked on the server against the same seeded timetable
 * the game is drawn from (sim.ts ↔ game.seat_free).
 */
export type Scene = 'subway' | 'restaurant' | 'park';

export interface SeatLevel {
  name: string;
  scene: Scene;
  /** Real seats. */
  seats: number;
  /** Seats needed to pass (your party). */
  need: number;
  seconds: number;
  /** 1 (calm) – 5 (rush hour). */
  chaos: number;
  /** Always-free "it's not a seat, but…" spots hidden in the scenery. */
  oddSpots: number;
}

export interface SeatPublic {
  body: string;
  levels: SeatLevel[];
  /** Who the seats are for ("the family"). */
  party: string;
}

export interface SeatView {
  body: string;
  levels: SeatLevel[];
  party: string;
  level: number;
  run: { seed: number; level: number } | null;
}

export const TOKYO: SeatLevel[] = [
  { name: 'Yamanote Line, mid-morning', scene: 'subway', seats: 14, need: 2, seconds: 45, chaos: 1, oddSpots: 0 },
  { name: 'Ramen counter at lunch', scene: 'restaurant', seats: 12, need: 3, seconds: 45, chaos: 2, oddSpots: 1 },
  { name: 'Park benches, cherry blossom day', scene: 'park', seats: 10, need: 4, seconds: 50, chaos: 3, oddSpots: 2 },
  { name: 'Ginza Line at rush hour', scene: 'subway', seats: 18, need: 6, seconds: 60, chaos: 4, oddSpots: 2 },
  { name: 'Izakaya on a Friday night', scene: 'restaurant', seats: 16, need: 6, seconds: 60, chaos: 5, oddSpots: 2 },
];

export default defineStage<SeatPublic, Record<string, never>, SeatView>({
  type: 'seatfinder',
  label: 'Seat finder',
  description: 'A packed train, restaurant or park where people constantly stand up and sit back down. Grab free seats for the whole party before time runs out. Levels get busier.',
  icon: Armchair,
  hue: 350,
  category: 'logic',
  order: 6,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'Each of you works through your own levels — the first to clear the last one solves it.',
  templates: [
    {
      id: 'tokyo',
      label: 'Tokyo, party of six',
      description: 'Five levels from a quiet train to a Friday-night izakaya.',
      title: 'Party of six',
      config: () => ({
        public: {
          body: 'Remember Japan? Finding seats for everyone was a **sport**. Tap seats the instant they’re free to save them. Tip: not every good seat is a seat.',
          levels: TOKYO.map((l) => ({ ...l })),
          party: 'the family',
        },
        secret: {},
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.levels?.length ?? 0} levels · up to ${Math.max(0, ...(p.levels ?? []).map((l) => l.need))} seats`;
  },
  issues({ public: p }) {
    const out: string[] = [];
    if (!p.levels?.length) out.push('Add at least one level.');
    if (p.levels?.some((l) => l.need > l.seats + l.oddSpots)) out.push('A level needs more seats than it has.');
    return out;
  },
  describeLive(live: { levels?: Record<string, number> }) {
    const best = Math.max(0, ...Object.values(live.levels ?? {}));
    return [{ label: 'Furthest level', value: String(best + 1) }];
  },
  estimate({ public: p }) {
    const secs = (p.levels ?? []).reduce((a, l) => a + l.seconds, 0);
    return { minutes: (secs / 60) * 2.5, high: (secs / 60) * 5, basis: `${p.levels?.length ?? 0} timed levels, a couple of tries each` };
  },
});
