/** Types owned by this style. Nothing outside this folder should import them. */

/** Stored on the puzzle (game.campaigns.theme_config). Sent to players — never put answers here. */
export interface SkeletonConfig {
  boardName: string;
  pinColour: string;
}

/** Stored on each stage (game.stages.placement). Sent to players. */
export interface SkeletonPlacement {
  /** A note pinned next to the card. */
  note?: string;
}
