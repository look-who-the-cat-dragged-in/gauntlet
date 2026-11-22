/**
 * A runner theme is pure presentation: it receives positions in world pixels
 * and draws them. It cannot affect the simulation, hitboxes or scoring, so
 * swapping themes is always safe. World size is WORLD_W × WORLD_H.
 */
export const WORLD_W = 800;
export const WORLD_H = 260;
export const GROUND_Y = 214;

export interface FrameInfo {
  tick: number;
  /** Distance travelled, in world pixels (use for parallax). */
  distance: number;
  speed: number;
}

export interface PlayerPose {
  x: number;
  /** Top-left of the hitbox, world px. */
  y: number;
  w: number;
  h: number;
  ducking: boolean;
  airborne: boolean;
  dead: boolean;
  tick: number;
}

export interface ObstacleShape {
  x: number;
  y: number;
  w: number;
  h: number;
  /** 0 small ground, 1 tall ground, 2 low flyer, 3 mid flyer, 4 high flyer */
  kind: number;
  /** How many units wide a ground cluster is. */
  n: number;
  tick: number;
  /** Stable per-obstacle number for visual variety. */
  seed: number;
}

export interface RunnerTheme {
  id: string;
  name: string;
  description: string;
  hud: { text: string; dim: string; accent: string; panel: string };
  names: { runner: string; ground: string; flyer: string };
  drawBackground(ctx: CanvasRenderingContext2D, f: FrameInfo): void;
  drawGround(ctx: CanvasRenderingContext2D, f: FrameInfo): void;
  drawObstacle(ctx: CanvasRenderingContext2D, o: ObstacleShape): void;
  drawPlayer(ctx: CanvasRenderingContext2D, p: PlayerPose): void;
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** Cheap deterministic hash → [0, 1). */
export function hash01(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
