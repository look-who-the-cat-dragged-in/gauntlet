import { Palmtree } from 'lucide-react';
import { lazy } from 'react';
import type { IslandConfig, IslandPlacement, ThemeModule } from '../types';
import { defaultIslandConfig } from './defaults';

/**
 * Island — a little island of residents. Each challenge is a resident who
 * needs help; solving it makes them happy (and can build something new on
 * the island). Fill the happiness meter to reach the prize.
 */
const island: ThemeModule<IslandConfig> = {
  id: 'island',
  label: 'Island life',
  description: 'A little island of residents who each need a hand. Every solved challenge makes the island happier — and can build something new.',
  icon: Palmtree,
  hue: 160,
  boardOnly: true,
  defaultConfig: defaultIslandConfig,
  Board: lazy(() => import('./IslandBoard')),
  Banner: lazy(() => import('./IslandBanner')),
  ConfigEditor: lazy(() => import('./IslandEditor')),
  PlacementEditor: lazy(() => import('./IslandPlacement')),
  describePlacement(config, p: IslandPlacement) {
    const who = config.residents?.find((r) => r.id === p.residentId);
    return who ? `Asked by ${who.name}` : 'On the notice board';
  },
};
export default island;
