import { hashRand } from '../../lib/prng';

/** Button size settings, shared by the player view, editor and server. */
export interface ClickerSize {
  base: number;
  vary: boolean;
  min: number;
  max: number;
}

export const DEFAULT_SIZE: ClickerSize = { base: 72, vary: false, min: 28, max: 120 };

export interface Rect {
  x: number;
  y: number;
  size: number;
}

/**
 * Where button #k sits inside a w × h arena. Must match `game.click_rect`
 * byte-for-byte: the server rejects clicks that miss this rectangle.
 */
export function clickRect(seed: number, k: number, w: number, h: number, sizeCfg: Partial<ClickerSize>): Rect {
  const base = Math.max(8, Math.floor(sizeCfg.base ?? DEFAULT_SIZE.base));
  const min = Math.max(8, Math.floor(sizeCfg.min ?? DEFAULT_SIZE.min));
  const max = Math.max(8, Math.floor(sizeCfg.max ?? DEFAULT_SIZE.max));
  let size = sizeCfg.vary ? Math.floor(Math.min(min, max) + hashRand(seed, k, 2) * Math.abs(max - min)) : base;
  size = Math.max(1, Math.min(size, w, h));
  return {
    x: hashRand(seed, k, 0) * (w - size),
    y: hashRand(seed, k, 1) * (h - size),
    size,
  };
}
