/**
 * Style: skeleton
 * Made from src/themes/_template (`npm run new:theme <id>` makes another).
 *
 * A small but complete example: a "notice board" of pinned cards, a banner
 * above each challenge with the note it was pinned with, a config editor
 * for the board's name, and a placement editor for each stage's note.
 *
 * Every hook below is optional except id/label/description/icon/hue/
 * defaultConfig — delete what you don't need.
 *
 * Contract: src/themes/types.ts · Guide: docs/PLUGINS.md
 */
import { Pin } from 'lucide-react';
import { lazy } from 'react';
import { defineTheme } from '../../sdk/define';
import { starters } from './starters';
import type { SkeletonConfig, SkeletonPlacement } from './types';

export default defineTheme<SkeletonConfig>({
  id: 'skeleton',
  label: 'Skeleton',
  description: 'A notice board of pinned challenges. (Template — describe your style in a sentence or two.)',
  icon: Pin,
  hue: 45,
  order: 100,
  version: '0.1.0',
  author: 'Your name',

  /** A fresh config for a new puzzle. Must be plain JSON (it's stored on the puzzle and sent to players). */
  defaultConfig: () => ({ boardName: 'The notice board', pinColour: '#e4572e' }),

  /** Puzzle settings this style can't work without (locked in the control panel). */
  requires: { playMode: 'board' },

  /** Ready-made stage lists for a new puzzle in this style. */
  starters,

  /** Characters other stages can borrow (lineup suspects, etc.). This style has none. */
  // cast: (config) => config.people.map((p) => ({ id: p.id, name: p.name, look: p.look })),

  Board: lazy(() => import('./Board')),
  Banner: lazy(() => import('./Banner')),
  ConfigEditor: lazy(() => import('./ConfigEditor')),
  PlacementEditor: lazy(() => import('./PlacementEditor')),

  /** One line for the Stages list. */
  describePlacement(_config, placement: SkeletonPlacement) {
    return placement.note?.trim() ? `Pinned: “${placement.note.trim()}”` : null;
  },
});
