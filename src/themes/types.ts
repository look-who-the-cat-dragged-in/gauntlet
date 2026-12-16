import type { LucideIcon } from 'lucide-react';
import type { ComponentType, LazyExoticComponent } from 'react';
import type { Board, PlayerInfo, TeamMember } from '../player/api';
import type { CastMember } from '../stages/types';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  STYLE (THEME) PLUGIN CONTRACT
 * ─────────────────────────────────────────────────────────────────────────────
 * A style changes how a puzzle *looks* — the board players pick challenges
 * from and a banner above each challenge — never how answers are checked.
 * Answers live in stages; a style only knows titles and "placements" (which
 * resident asks for a stage, which object on which floor hides it).
 *
 *   src/themes/<id>/
 *     index.ts     export default defineTheme({...})
 *     starters.ts  (optional) ready-made stage lists for a new puzzle
 *     …            Board / Banner / editors, lazy-loaded from index.ts
 *
 * The registry discovers every folder with an index.ts (folders starting
 * with "_" are skipped; kit folders like avatar/ have no index.ts).
 * `npm run new:theme <id>` copies src/themes/_template. The style's config
 * and each stage's placement are free-form JSON it alone understands.
 * Full guide: docs/PLUGINS.md.
 */
export type ThemeId = string;
export type ThemeConfig = Record<string, any>;
export type Placement = Record<string, any>;

export interface ThemeBoardProps<C = ThemeConfig> {
  board: Board;
  members: TeamMember[];
  me: PlayerInfo;
  teamName: string;
  /** The puzzle's player-facing title. */
  title: string;
  config: C;
  onOpen: (stageId: string) => void;
}

export interface ThemeBannerProps<C = ThemeConfig> {
  config: C;
  placement: Placement;
  title: string;
}

export interface PlacementEditorProps<C = ThemeConfig> {
  config: C;
  value: Placement;
  onChange: (next: Placement) => void;
  stageTitle: string;
  /** 0-based section the stage falls in (escape room: its floor). Null for drafts. */
  section: number | null;
  /**
   * Every stage in the puzzle, in play order — this one included (marked
   * `current`, with its last-saved placement; use `value` for the edit in
   * progress). Lets a style draw the neighbours (the other objects in the
   * room) so the game master can see where things already are.
   * Optional: older callers may leave it out.
   */
  stages?: PlacementNeighbour[];
  /** Jump to another stage's editor (saves this one first if it has changes). */
  onOpenStage?: (id: string) => void;
}

/** One stage, as the placement editor sees its neighbours. */
export interface PlacementNeighbour {
  id: string;
  title: string;
  placement: Placement;
  /** False for drafts players can't see yet. */
  live: boolean;
  /** True for the stage being edited. */
  current: boolean;
  /**
   * 0-based section, counted the same way as PlacementEditorProps.section:
   * live stages where they are now; a draft where it would land if it (and
   * the stage being edited) went live.
   */
  section: number | null;
}

export interface ConfigEditorProps<C = ThemeConfig> {
  value: C;
  onChange: (next: C) => void;
}

/**
 * Puzzle settings a style can't work without. The control panel applies
 * them when the style is picked and locks the matching switches.
 */
export interface ThemeRequirements {
  /** 'board': teammates pick challenges from a board (no one-at-a-time path). */
  playMode?: 'board' | 'path';
  /** The board needs the total stage count (e.g. for a progress meter). */
  showStageTotal?: boolean;
  /** The board needs stage numbers. */
  showStageNumbers?: boolean;
}

/* ---------- Starter sets ---------- */

/**
 * One stage in a starter set. It's created as a DRAFT from one of its type's
 * templates, already placed in the style.
 */
export interface StarterStage {
  /** Stage type id (a folder in src/stages). Unknown types are skipped. */
  type: string;
  /** Template id within the stage type ('' = its first template). */
  template: string;
  title: string;
  placement: Placement;
  /** Starts a new section (in an escape room: a new floor). */
  checkpoint?: boolean;
}

/** A ready-made list of challenges for a new puzzle in this style. */
export interface Starter {
  id: string;
  label: string;
  description: string;
  stages: StarterStage[];
}

/* ---------- The module ---------- */

export interface ThemeModule<C = any> {
  /* ---- identity ---- */
  /** Unique id; must equal the folder name and match ^[a-z][a-z0-9_]{1,30}$. Stored on each puzzle. */
  id: ThemeId;
  label: string;
  /** One or two sentences, shown in the Library. */
  description: string;
  icon: LucideIcon;
  /** Accent hue for the control panel. */
  hue: number;
  /** Sort order in pickers (lower first; ties sort by label). */
  order?: number;
  version?: string;
  author?: string;
  /** Retired styles keep working for existing puzzles but aren't offered for new ones. */
  retired?: boolean;

  /* ---- data ---- */
  /** A fresh config for a new puzzle in this style. */
  defaultConfig(): C;
  /** Puzzle settings this style can't work without. */
  requires?: ThemeRequirements;
  /** Ready-made stage lists offered when creating a puzzle in this style. */
  starters?: Starter[];
  /**
   * Characters this style can lend to stage editors (e.g. island residents
   * as suspects in a lineup). Stages read them as EditorProps.campaign.cast.
   */
  cast?(config: C): CastMember[];

  /* ---- player-facing hooks ---- */
  /** Replaces the default card board. Omit to use the default board. */
  Board?: LazyExoticComponent<ComponentType<ThemeBoardProps<C>>>;
  /** Shown above a challenge (e.g. the resident asking for help). */
  Banner?: LazyExoticComponent<ComponentType<ThemeBannerProps<C>>>;

  /* ---- control-panel hooks ---- */
  /** Edit the puzzle's style config. */
  ConfigEditor?: LazyExoticComponent<ComponentType<ConfigEditorProps<C>>>;
  /** Edit where one stage sits in the style. */
  PlacementEditor?: LazyExoticComponent<ComponentType<PlacementEditorProps<C>>>;
  /** One line for the stage list ("Asked by Doris", "Floor 2 · the safe"). */
  describePlacement?(config: C, placement: Placement, section: number | null): string | null;
}

/** Marks an object as a style module so the registry can recognise it. */
export const THEME_BRAND = Symbol.for('gauntlet.theme');

/**
 * Declare a style. Use as the default export of src/themes/<id>/index.ts:
 *
 *   export default defineTheme<MyConfig>({ id: 'myid', label: 'My style', … });
 */
export function defineTheme<C>(m: ThemeModule<C>): ThemeModule<C> {
  return Object.assign(m, { [THEME_BRAND]: true });
}

export function isThemeModule(x: unknown): x is ThemeModule {
  return !!x && typeof x === 'object' && (x as any)[THEME_BRAND] === true;
}
