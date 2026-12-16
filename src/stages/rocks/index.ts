import { Truck } from 'lucide-react';
import { lazy } from 'react';
import { defineStage } from '../../sdk/define';

/**
 * Unload the truck — a pickup bed heaped with rocks from the quarry, and the
 * only way to empty it is one rock at a time. Drag each one out onto the
 * ground (tap-a-rock-then-tap-the-ground also works). When the last rock is
 * out the truck drives off by itself (the button is a manual fallback). Every
 * rock is a different shape and size; the pile is different for every team.
 * Input handling is explained at the top of Player.tsx; the teammate-safe
 * counting lives in sync.ts.
 */
export interface RocksPublic {
  body: string;
  count: number;
  /** Rock size range, in scene units (the bed is about 600 wide). */
  minSize: number;
  maxSize: number;
  truckColor: string;
  /** What's said when the truck drives off. */
  doneText: string;
}

export interface RocksView extends RocksPublic {
  seed: number | null;
  unloaded: number;
}

export default defineStage<RocksPublic, Record<string, never>, RocksView>({
  type: 'rocks',
  label: 'Unload the truck',
  description: 'A truck bed piled with rocks. Drag every single one out onto the ground, then send the truck away. Pure, honest labour.',
  icon: Truck,
  hue: 15,
  category: 'action',
  order: 4,
  chrome: 'standard',
  width: 'wide',
  hasBody: true,
  coop: 'You can both unload at once — the rocks add up.',
  templates: [
    {
      id: 'quarry',
      label: 'A load from the quarry',
      description: '80 rocks of every shape and size.',
      title: 'Saturday at the quarry',
      config: () => ({
        public: {
          body: 'You know the drill. A full load from the quarry, and it isn’t going to unload itself. **Every. Single. Rock.**',
          count: 80,
          minSize: 22,
          maxSize: 58,
          truckColor: '#b8322d',
          doneText: 'Truck’s empty. Same time next week?',
        },
        secret: {},
      }),
    },
  ],
  Player: lazy(() => import('./Player')),
  Editor: lazy(() => import('./Editor')),
  summarize({ public: p }) {
    return `${p.count} rocks`;
  },
  describeLive(live: { unloaded?: number; count?: number }) {
    return [{ label: 'Unloaded', value: `${live.unloaded ?? 0}/${live.count ?? '?'}` }];
  },
  estimate({ public: p }) {
    return { minutes: (p.count ?? 80) * 0.03 + 1, high: (p.count ?? 80) * 0.05 + 2, splittable: true, basis: `${p.count} rocks at ~2 seconds each` };
  },
});
