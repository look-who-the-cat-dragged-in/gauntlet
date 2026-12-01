import type { LucideIcon } from 'lucide-react';
import type { ComponentType, LazyExoticComponent } from 'react';
import type { Board, PlayerInfo, TeamMember } from '../player/api';
import type { MediaItem } from '../stages/shared/media';
import type { AvatarLook } from './avatar/look';

/**
 * Puzzle themes.
 *
 * A theme changes how a puzzle *looks* — the board players pick challenges
 * from, and a little banner above each challenge — never how it's checked.
 * Answers live in stages; a theme only knows titles and "placements" (which
 * resident asks for a stage, which object on which floor hides it).
 *
 * To add a theme: create src/themes/<id>/ with an index.ts exporting a
 * ThemeModule, and add it to ./registry.ts. Its config and placements are
 * free-form JSON stored on the puzzle and on each stage.
 */
export type ThemeId = 'classic' | 'island' | 'escape' | (string & {});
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
}

export interface ConfigEditorProps<C = ThemeConfig> {
  value: C;
  onChange: (next: C) => void;
}

export interface ThemeModule<C = any> {
  id: ThemeId;
  label: string;
  description: string;
  icon: LucideIcon;
  /** Accent hue for the control panel. */
  hue: number;
  defaultConfig(): C;
  /** Replaces the classic card board. Omit to use the classic board. */
  Board?: LazyExoticComponent<ComponentType<ThemeBoardProps<C>>>;
  /** Shown above a challenge (e.g. the resident asking for help). */
  Banner?: LazyExoticComponent<ComponentType<ThemeBannerProps<C>>>;
  /** Control panel: edit the puzzle's theme config. */
  ConfigEditor?: LazyExoticComponent<ComponentType<ConfigEditorProps<C>>>;
  /** Control panel: edit where one stage sits in the theme. */
  PlacementEditor?: LazyExoticComponent<ComponentType<PlacementEditorProps<C>>>;
  /** One line for the stage list ("Asked by Doris", "Floor 2 · the safe"). */
  describePlacement?(config: C, placement: Placement, section: number | null): string | null;
  /** Island / escape room only make sense as a board. */
  boardOnly?: boolean;
}

/* ---------- Island ---------- */

export interface Resident {
  id: string;
  name: string;
  look: AvatarLook;
  /** Optional photo used as the face (storage path). */
  photo?: MediaItem | null;
  /** What they say when tapped and they have nothing to ask. */
  chatter?: string;
}

export type BuildKind =
  | 'house'
  | 'tree'
  | 'fountain'
  | 'lighthouse'
  | 'garden'
  | 'statue'
  | 'bench'
  | 'windmill'
  | 'campfire'
  | 'pier'
  | 'hottub'
  | 'ferris'
  | 'flag'
  | 'rocket';

export interface IslandConfig {
  islandName: string;
  residents: Resident[];
  /** Label on the meter ("Island happiness"). */
  meterLabel: string;
  /** Random lines residents say when there's nothing to ask. */
  chatter: string[];
  sky: 'day' | 'sunset' | 'night';
  /** Shown on the notice board for challenges no resident is asking for. */
  noticeBoardTitle: string;
}

export interface IslandPlacement {
  residentId?: string;
  /** What the resident says when you walk up ("I need help…"). */
  request?: string;
  /** What they say after it's solved. */
  thanks?: string;
  /** Something that gets built on the island when it's solved. */
  build?: BuildKind | '';
}

/* ---------- Escape room ---------- */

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
