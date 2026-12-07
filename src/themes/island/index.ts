import { Palmtree } from 'lucide-react';
import { lazy } from 'react';
import { defineTheme } from '../../sdk/define';
import { defaultIslandConfig } from './defaults';
import { starters } from './starters';
import type { IslandConfig, IslandPlacement } from './types';

/**
 * Island — a little island of residents. Each challenge is a resident who
 * needs help; solving it makes them happy (and can build something new on
 * the island). Fill the happiness meter to reach the prize.
 *
 * Hooks used: Board, Banner, ConfigEditor, PlacementEditor,
 * describePlacement, cast (residents → stage editors), starters.
 */
export default defineTheme<IslandConfig>({
  id: 'island',
  label: 'Island life',
  description: 'A little island of residents who each need a hand. Every solved challenge makes the island happier — and can build something new.',
  icon: Palmtree,
  hue: 160,
  order: 10,
  version: '1.0.0',
  author: 'Built-in',
  // The happiness meter needs the total, and residents are met in any order.
  requires: { playMode: 'board', showStageTotal: true },
  defaultConfig: defaultIslandConfig,
  starters,
  cast: (config) => (config.residents ?? []).map((r) => ({ id: r.id, name: r.name, look: r.look, photo: r.photo ?? null })),
  Board: lazy(() => import('./IslandBoard')),
  Banner: lazy(() => import('./IslandBanner')),
  ConfigEditor: lazy(() => import('./IslandEditor')),
  PlacementEditor: lazy(() => import('./IslandPlacement')),
  describePlacement(config, p: IslandPlacement) {
    const who = config.residents?.find((r) => r.id === p.residentId);
    return who ? `Asked by ${who.name}` : 'On the notice board';
  },
});
