/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  PLUGIN SDK · define
 * ─────────────────────────────────────────────────────────────────────────────
 * What a plugin's index.ts imports: the define helpers and the contract
 * types. Deliberately free of components, so a plugin's metadata loads
 * without pulling its UI into the main bundle (the UI is lazy-loaded).
 *
 *   import { lazy } from 'react';
 *   import { defineStage } from '../../sdk/define';
 *   export default defineStage({ type: 'mytype', …, Player: lazy(() => import('./Player')) });
 *
 * Player.tsx, Editor.tsx and style components import from '../../sdk'
 * (the full kit) instead. See docs/PLUGINS.md.
 */

/* ---- stage types ---- */
export { defineStage, STAGE_CATEGORY_LABELS } from '../stages/types';
export type {
  ActResult,
  CastMember,
  EditorCampaign,
  EditorProps,
  Estimate,
  LiveFact,
  PlayerStageProps,
  StageCategory,
  StageConfig,
  StageMeta,
  StageMetaInfo,
  StageModule,
  StageTemplate,
} from '../stages/types';

/* ---- styles ---- */
export { defineTheme } from '../themes/types';
export type {
  ConfigEditorProps,
  Placement,
  PlacementEditorProps,
  Starter,
  StarterStage,
  ThemeBannerProps,
  ThemeBoardProps,
  ThemeConfig,
  ThemeModule,
  ThemeRequirements,
} from '../themes/types';

/* ---- data shared with the player app ---- */
export type { Board, BoardItem, PlayerInfo, TeamMember } from '../player/api';
export type { MediaItem } from '../stages/shared/media';
export type { AvatarLook } from '../themes/avatar/look';
