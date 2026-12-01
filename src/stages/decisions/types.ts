import type { AvatarLook } from '../../themes/avatar/look';

/** Shapes for the decisions stage (kept apart from index.ts so data files and tests can import them). */
export interface Meter {
  id: string;
  label: string;
  emoji: string;
  start: number;
}

export interface DecisionChoice {
  label: string;
  effects: Record<string, number>;
  reply: string;
}

export interface DecisionCard {
  id: string;
  who: string;
  emoji: string;
  look?: AvatarLook | null;
  text: string;
  choices: DecisionChoice[];
}

export interface DecisionsPublic {
  body: string;
  meters: Meter[];
  goal: { meter: string; target: number };
  /** Cards per run. */
  rounds: number;
  /** A meter hitting zero ends the run. */
  failAtZero: boolean;
}

export interface DecisionsSecret {
  cards: DecisionCard[];
}

export interface PublicCard {
  who: string;
  emoji: string;
  look?: AvatarLook | null;
  text: string;
  choices: string[];
}

export interface DecisionsView {
  body: string;
  meters: Meter[];
  goal: DecisionsPublic['goal'];
  rounds: number;
  failAtZero: boolean;
  run: { i: number; meters: Record<string, number>; card: PublicCard | null } | null;
  runs: number;
  best: number;
}

