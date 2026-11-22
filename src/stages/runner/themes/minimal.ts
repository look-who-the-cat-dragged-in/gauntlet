import { GROUND_Y, hash01, roundRect, WORLD_H, WORLD_W, type RunnerTheme } from './types';

/** "Paper" — flat shapes on warm paper. Calm, legible, no distractions. */
export const minimal: RunnerTheme = {
  id: 'minimal',
  name: 'Paper',
  description: 'Flat shapes on warm paper. Calm and very legible.',
  hud: { text: '#2b2620', dim: 'rgba(43, 38, 32, 0.5)', accent: '#c25e3a', panel: 'rgba(255, 252, 245, 0.7)' },
  names: { runner: 'the dot', ground: 'pillars', flyer: 'drones' },

  drawBackground(ctx, f) {
    ctx.fillStyle = '#f4efe4';
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
    const far = f.distance * 0.25;
    ctx.fillStyle = '#e9e1d1';
    for (let i = -1; i < 8; i++) {
      const k = Math.floor(far / 140) + i;
      const x = k * 140 - far;
      const r = 26 + hash01(k) * 30;
      ctx.beginPath();
      ctx.arc(x + 70, GROUND_Y + 10, r + 30, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(194, 94, 58, 0.12)';
    ctx.beginPath();
    ctx.arc(640, 60, 26, 0, Math.PI * 2);
    ctx.fill();
  },

  drawGround(ctx, f) {
    ctx.fillStyle = '#e3d9c6';
    ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#2b2620';
    ctx.fillRect(0, GROUND_Y, WORLD_W, 1.5);
    ctx.fillStyle = 'rgba(43, 38, 32, 0.25)';
    const off = f.distance % 26;
    for (let x = -off; x < WORLD_W; x += 26) ctx.fillRect(x, GROUND_Y + 10 + ((x + f.distance) % 3), 8, 1.2);
  },

  drawObstacle(ctx, o) {
    if (o.kind >= 2) {
      const cx = o.x + o.w / 2;
      const cy = o.y + o.h / 2;
      const flap = Math.sin(o.tick * 0.5 + o.seed) * 3;
      ctx.fillStyle = '#c25e3a';
      roundRect(ctx, o.x + 4, cy - 2 + flap * 0.3, o.w - 8, 4, 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx, cy + 3, o.h * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f4efe4';
      ctx.beginPath();
      ctx.arc(cx + 3, cy + 2, 2.4, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    const unit = o.w / o.n;
    ctx.fillStyle = o.kind === 1 ? '#2b2620' : '#4b443a';
    for (let i = 0; i < o.n; i++) {
      roundRect(ctx, o.x + i * unit + 1.5, o.y, unit - 3, o.h, 3);
      ctx.fill();
    }
  },

  drawPlayer(ctx, p) {
    const { x, y, w, h, ducking, dead, tick, airborne } = p;
    const bob = airborne || dead ? 0 : Math.abs(Math.sin(tick * 0.5)) * 2;
    ctx.fillStyle = dead ? '#9a9184' : '#c25e3a';
    roundRect(ctx, x + 2, y - bob, w - 4, h - 2, ducking ? 12 : 16);
    ctx.fill();
    ctx.fillStyle = '#f4efe4';
    const ey = y + (ducking ? h * 0.38 : h * 0.3) - bob;
    ctx.beginPath();
    ctx.arc(x + w * 0.7, ey, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b2620';
    ctx.beginPath();
    ctx.arc(x + w * 0.72 + 1, ey, dead ? 1 : 2.4, 0, Math.PI * 2);
    ctx.fill();
  },
};
