import type { MediaItem } from '../shared/media';

/** Shapes for the over/under stage (kept apart from index.ts so data files and tests can import them). */
export interface OUItem {
  id: string;
  name: string;
  count: number;
  /** Shown after the guess (the source, a funny ingredient…). */
  note: string;
  image?: MediaItem | null;
  /** This item's own safety margin (bigger for long, changeable labels). */
  margin?: number;
  /** GM-only: where the number came from ('checked' = matched against a published label). */
  source?: 'checked' | 'label' | string;
  /**
   * Optional: the full list behind `count` (e.g. every ingredient on the
   * label). Shown to the player after they guess, never before.
   */
  list?: string[];
  /** GM-only: where it was checked (a site or listing), shown in the editor. */
  ref?: string;
}

export interface OUPublic {
  body: string;
  mode: 'line' | 'versus';
  streak: number;
  /** "ingredients", "calories"… */
  unit: string;
}

export interface OUSecret {
  items: OUItem[];
  /** Smallest gap between a line (or the other food) and the real number. */
  margin: number;
}

export interface OUQuestion {
  a: { name: string; image?: MediaItem | null };
  b?: { name: string; image?: MediaItem | null } | null;
  line?: number | null;
}

export interface OUView {
  body: string;
  mode: OUPublic['mode'];
  target: number;
  unit: string;
  streak: number;
  best: number;
  question: OUQuestion | null;
}

