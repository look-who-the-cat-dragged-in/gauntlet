import type { RunnerPhysics } from '../engine/physics';
import type { RunnerSim } from '../engine/sim';
import { GROUND_Y, WORLD_H, WORLD_W, type RunnerTheme } from '../themes/types';

export interface HudInfo {
  score: number;
  best: number;
  target: number;
}

const pad = (n: number) => String(Math.max(0, Math.floor(n))).padStart(5, '0');

/**
 * Draws one frame: theme art for the world, then a theme-coloured HUD.
 * `ctx` must already be scaled so that 1 unit = 1 world pixel.
 */
export function renderFrame(ctx: CanvasRenderingContext2D, sim: RunnerSim | null, physics: RunnerPhysics, theme: RunnerTheme, hud: HudInfo) {
  const tick = sim?.tick ?? 0;
  const distancePx = (sim?.distance ?? 0) / 100;
  const frame = { tick, distance: distancePx, speed: (sim?.speed ?? physics.startSpeed) / 100 };

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WORLD_W, WORLD_H);
  ctx.clip();
  theme.drawBackground(ctx, frame);
  theme.drawGround(ctx, frame);

  if (sim) {
    for (const o of sim.obstacles) {
      const x = (o.x - sim.distance) / 100;
      const w = o.w / 100;
      if (x > WORLD_W + 20) break;
      if (x + w < -40) continue;
      const h = o.h / 100;
      theme.drawObstacle(ctx, { x, y: GROUND_Y - o.y / 100 - h, w, h, kind: o.kind, n: o.n, tick, seed: o.x % 9973 });
    }
  }

  const ducking = !!sim && sim.ducking;
  const w = (ducking ? physics.duckW : physics.standW) / 100;
  const h = (ducking ? physics.duckH : physics.standH) / 100;
  const y = (sim?.y ?? 0) / 100;
  theme.drawPlayer(ctx, {
    x: physics.playerX / 100,
    y: GROUND_Y - y - h,
    w,
    h,
    ducking,
    airborne: y > 0,
    dead: sim?.outcome === 'dead',
    tick,
  });
  ctx.restore();

  // HUD
  ctx.save();
  ctx.font = '600 15px "JetBrains Mono Variable", ui-monospace, monospace';
  ctx.textBaseline = 'top';
  ctx.textAlign = 'right';
  ctx.fillStyle = theme.hud.dim;
  ctx.fillText(`HI ${pad(hud.best)}`, WORLD_W - 108, 14);
  ctx.fillStyle = theme.hud.text;
  ctx.fillText(pad(hud.score), WORLD_W - 18, 14);
  ctx.font = '600 10px "Inter Variable", ui-sans-serif, sans-serif';
  ctx.fillStyle = theme.hud.dim;
  ctx.fillText(`GOAL ${pad(hud.target)}`, WORLD_W - 18, 34);
  const pct = Math.min(1, hud.score / Math.max(1, hud.target));
  ctx.fillStyle = theme.hud.panel;
  ctx.fillRect(18, 18, 160, 4);
  ctx.fillStyle = theme.hud.accent;
  ctx.fillRect(18, 18, 160 * pct, 4);
  ctx.restore();
}
