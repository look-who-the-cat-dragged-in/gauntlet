import type { LucideIcon } from 'lucide-react';
import type { ComponentType, LazyExoticComponent } from 'react';

/**
 * ─────────────────────────────────────────────────────────────────────────────
 *  STAGE PLUGIN CONTRACT
 * ─────────────────────────────────────────────────────────────────────────────
 * A stage type ("puzzle type") is a self-contained folder:
 *
 *   src/stages/<type>/
 *     index.ts    export default defineStage({...})  — metadata + lazy imports
 *     Player.tsx  what the player sees and does       (PlayerStageProps)
 *     Editor.tsx  the control-panel form for config   (EditorProps)
 *     server.sql  game.view_<type> / act_<type> / live_<type> / meta_<type>
 *                 — the only place answers are checked
 *
 * Nothing else needs editing: the registry discovers every folder with an
 * index.ts (folders starting with "_" are skipped), and the SQL bundler picks
 * up every server.sql. `npm run new:stage <type>` copies src/stages/_template.
 * The full guide is docs/PLUGINS.md; plugin code should import from src/sdk.
 */

export interface StageMeta {
  id: string;
  type: string;
  title: string;
  number: number | null;
  total: number | null;
  isDraft: boolean;
  startedAt: string;
}

export interface ActResult {
  ok: boolean;
  solved?: boolean;
  error?: string;
  retryAfter?: number;
  [key: string]: unknown;
}

export interface PlayerStageProps<V = any> {
  stage: StageMeta;
  /** Server-computed view (public config + live state). Never contains answers. */
  view: V;
  /** Send an action to this stage's act_<type> function. */
  act: <R extends ActResult = ActResult>(action: string, payload?: unknown) => Promise<R>;
  /** Show the "solved" moment. Call once the stage's own success animation is done. */
  complete: () => void;
  preview: boolean;
}

export interface StageConfig<P = any, S = any> {
  public: P;
  secret: S;
}

/**
 * Facts about a stage's config computed on the server by the type's optional
 * game.meta_<type>(s game.stages) function (e.g. { wordCount } for a secret
 * text the editor never downloads). Empty for types without one.
 */
export type StageMetaInfo = Record<string, any>;

export interface EditorProps<P = any, S = any> {
  stageId: string;
  value: StageConfig<P, S>;
  onChange: (next: StageConfig<P, S>) => void;
  meta?: StageMetaInfo;
  /**
   * The puzzle this stage belongs to. `cast` is whatever characters the
   * puzzle's style provides (ThemeModule.cast) — e.g. residents of an island —
   * so an editor can offer them without knowing which style is in use.
   */
  campaign?: EditorCampaign;
}

/** The puzzle an editor is working inside. */
export interface EditorCampaign {
  id: string;
  name: string;
  theme: string;
  themeConfig: Record<string, any>;
  /** Characters the puzzle's style provides (may be empty). */
  cast: CastMember[];
}

/**
 * A character a style can lend to stage editors (an island resident, a
 * suspect, a guest…). Stages must treat every field but id/name as optional.
 */
export interface CastMember {
  id: string;
  name: string;
  /** Avatar look (see src/themes/avatar/look.ts). */
  look?: import('../themes/avatar/look').AvatarLook;
  /** Optional photo used as the face. */
  photo?: import('./shared/media').MediaItem | null;
}

/**
 * Where a type sits in the "Add stage" picker and the Library. Free-form,
 * but these are the groups the control panel knows how to label.
 */
export type StageCategory = 'words' | 'logic' | 'action' | 'media' | 'story' | (string & {});

export const STAGE_CATEGORY_LABELS: Record<string, string> = {
  words: 'Words & trivia',
  logic: 'Logic & deduction',
  action: 'Action & skill',
  media: 'Photos & places',
  story: 'Story & pacing',
};

export interface StageTemplate<P = any, S = any> {
  id: string;
  label: string;
  description: string;
  title: string;
  config: () => StageConfig<P, S>;
}

export interface StageModule<P = any, S = any, V = any> {
  /* ---- identity ---- */
  /** Unique id; must equal the folder name and match ^[a-z][a-z0-9_]{1,30}$ (it names the SQL functions). */
  type: string;
  label: string;
  /** One or two sentences, shown in the Library. */
  description: string;
  icon: LucideIcon;
  /** Accent hue for this type's icon in the control panel. */
  hue: number;
  /** Group in the "Add stage" picker. */
  category: StageCategory;
  /** Sort order within the category (lower first; ties sort by label). */
  order?: number;
  /** Plugin version, shown in the Library. */
  version?: string;
  /** Who wrote it, shown in the Library. */
  author?: string;
  /**
   * Retired types still play and edit (existing stages keep working) but are
   * no longer offered for new stages. Use this instead of deleting a folder.
   */
  retired?: boolean;

  /* ---- layout ---- */
  /** 'standard': the host renders title + instructions above the stage. 'immersive': the stage owns the screen. */
  chrome: 'standard' | 'immersive';
  width: 'narrow' | 'wide';
  /** Whether the editor shows the shared "Instructions" field (public_config.body). */
  hasBody: boolean;

  /* ---- content ---- */
  /** Ready-made configs; the first is used when a stage is added without choosing. At least one. */
  templates: StageTemplate<P, S>[];

  /* ---- hooks ---- */
  Player: LazyExoticComponent<ComponentType<PlayerStageProps<V>>>;
  Editor: LazyExoticComponent<ComponentType<EditorProps<P, S>>>;
  /** One-line summary for the stage list, e.g. "Answer: ABCDE". */
  summarize(config: StageConfig<P, S>, meta?: StageMetaInfo): string;
  /** Problems that make the stage unsolvable (shown before going live). */
  issues?(config: StageConfig<P, S>, meta?: StageMetaInfo): string[];
  /** Turns the GM-only live state (from live_<type>) into labelled values. */
  describeLive?(live: any, now: number, names?: (playerId: string) => string): LiveFact[];
  /**
   * How long one person typically needs to solve it (for the control panel's
   * time budget). Return null when the type can't know — the game master's own
   * estimate, or a default, is used instead.
   */
  estimate?(config: StageConfig<P, S>, meta?: StageMetaInfo): Estimate | null;
  /** One line on how a team works it together, e.g. "Both can click at once — the clicks add up." */
  coop?: string;
  /**
   * The stage shows its own "you did it" screen after the winning move and
   * calls complete() when the player taps Continue (e.g. so they can read the
   * last answer). The host then waits for complete() instead of showing the
   * solved screen on its own after a few seconds. Leave unset for stages
   * that call complete() automatically after a short animation.
   */
  holdsSolve?: boolean;
}

/** A time estimate for one person working alone. */
export interface Estimate {
  /** Typical minutes. */
  minutes: number;
  /** An unlucky-but-plausible run (≈ 90th percentile), for luck-heavy stages. */
  high?: number;
  /** True if two people on it at once finish it about twice as fast. */
  splittable?: boolean;
  /** True if it needs the whole team at once (it ties everyone up for `minutes`). */
  everyone?: boolean;
  /** A ballpark rather than a calculation — worth replacing with your own number. */
  rough?: boolean;
  /** How the number was worked out, shown next to it. */
  basis: string;
}

export interface LiveFact {
  label: string;
  value: string;
  /** Monospace, blurred until hovered (e.g. a live passcode). */
  secret?: boolean;
}

/** Marks an object as a stage module so the registry can recognise it. */
export const STAGE_BRAND = Symbol.for('gauntlet.stage');

/**
 * Declare a stage type. Use as the default export of src/stages/<type>/index.ts:
 *
 *   export default defineStage({ type: 'mytype', label: 'My type', … });
 */
export function defineStage<P, S, V>(m: StageModule<P, S, V>): StageModule<P, S, V> {
  return Object.assign(m, { [STAGE_BRAND]: true });
}

export function isStageModule(x: unknown): x is StageModule {
  return !!x && typeof x === 'object' && (x as any)[STAGE_BRAND] === true;
}
