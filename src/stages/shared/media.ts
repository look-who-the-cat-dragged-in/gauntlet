/** An uploaded photo referenced from a stage config. Paths are storage paths ("media/…"). */
export interface MediaItem {
  path: string;
  thumb?: string;
  caption?: string;
  w?: number;
  h?: number;
}
