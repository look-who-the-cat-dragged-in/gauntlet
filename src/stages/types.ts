import type { LucideIcon } from 'lucide-react';
import type { ComponentType, LazyExoticComponent } from 'react';

/**
 * The contract every puzzle type implements. A type is a folder in
 * src/stages/<type>/ containing:
 *   index.ts    — this module definition (keep it tiny; lazy-load the rest)
 *   Player.tsx  — what the player sees and does
 *   Editor.tsx  — the control-panel form for its config
 *   server.sql  — view_/act_/live_<type> functions (the only place answers are checked)
 * Register it in ./registry.ts and it shows up everywhere.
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

export interface StageMetaInfo {
  wordCount?: number;
}

export interface EditorProps<P = any, S = any> {
  stageId: string;
  value: StageConfig<P, S>;
  onChange: (next: StageConfig<P, S>) => void;
  meta?: StageMetaInfo;
  /**
   * The puzzle this stage belongs to (v3). Lets an editor borrow from the
   * puzzle's theme — e.g. the lineup game can use the island's residents.
   */
  campaign?: { id: string; name: string; theme: string; themeConfig: Record<string, any> };
}

export interface StageTemplate<P = any, S = any> {
  id: string;
  label: string;
  description: string;
  title: string;
  config: () => StageConfig<P, S>;
}

export interface StageModule<P = any, S = any, V = any> {
  type: string;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Accent hue for this type's icon in the control panel. */
  hue: number;
  /** 'standard': the host renders title + instructions above the stage. 'immersive': the stage owns the screen. */
  chrome: 'standard' | 'immersive';
  width: 'narrow' | 'wide';
  /** Whether the editor shows the shared "Instructions" field (public_config.body). */
  hasBody: boolean;
  templates: StageTemplate<P, S>[];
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

export function defineStage<P, S, V>(m: StageModule<P, S, V>): StageModule<P, S, V> {
  return m;
}
