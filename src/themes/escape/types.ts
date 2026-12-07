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

export interface EscapePlacement {
  object?: ObjectKind;
  /** "The old safe". Defaults to the object's name. */
  label?: string;
  /** What they read when they inspect it ("It's locked. A note says…"). */
  prompt?: string;
  /** Position in the room, 0–1 from the left / top of the floor area. */
  x?: number;
  y?: number;
}
