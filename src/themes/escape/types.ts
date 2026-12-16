/**
 * Types owned by the Escape room style. Nothing outside src/themes/escape/
 * should import these.
 */

export type RoomStyle = 'lobby' | 'office' | 'library' | 'lab' | 'basement' | 'attic' | 'kitchen' | 'vault';

export type ObjectKind =
  | 'safe'
  | 'painting'
  | 'bookshelf'
  | 'desk'
  | 'clock'
  | 'chest'
  | 'computer'
  | 'plant'
  | 'lamp'
  | 'piano'
  | 'fridge'
  | 'tv'
  | 'mirror'
  | 'vase'
  | 'phone'
  | 'crate'
  | 'radio'
  | 'globe'
  | 'cabinet'
  | 'espresso';

export interface Floor {
  id: string;
  name: string;
  /** Shown when they arrive on the floor. */
  intro: string;
  style: RoomStyle;
}

export interface EscapeConfig {
  buildingName: string;
  floors: Floor[];
  /** What the exit is called on the last floor ("the front door"). */
  exitLabel: string;
}

/**
 * What happens to the object once its challenge is solved:
 *   'stay'   it stays where it is, with a tick (the default)
 *   'open'   it's drawn opened up — the safe door swings open, the chest lid
 *            lifts, the painting swings aside to show the hole behind it…
 *   'remove' it's taken away, leaving only a trace (a clean patch on the
 *            wallpaper where it hung, a dust ring where it stood)
 */
export type AfterSolve = 'stay' | 'open' | 'remove';

export interface EscapePlacement {
  object?: ObjectKind;
  /** See AfterSolve. Missing = 'stay'. */
  afterSolve?: AfterSolve;
  /** "The old safe". Defaults to the object's name. */
  label?: string;
  /** What they read when they inspect it ("It's locked. A note says…"). */
  prompt?: string;
  /** Position in the room, 0–1 from the left / top of the floor area. */
  x?: number;
  y?: number;
}
