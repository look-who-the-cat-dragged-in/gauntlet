import type { MediaItem } from '../../stages/shared/media';
import type { AvatarLook } from '../avatar/look';

/**
 * Types owned by the Island style. Nothing outside src/themes/island/ should
 * import these — other plugins see residents through ThemeModule.cast.
 */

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
