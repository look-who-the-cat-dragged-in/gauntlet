import { GROUND_Y, hash01, roundRect, WORLD_H, WORLD_W, type RunnerTheme } from './types';

/**
 * "Tung Tung" — a pre-dawn night market. A wooden log with a bat sprints
 * past drums and crates while bats swoop overhead. Original artwork.
 */
const WOOD = '#b9834d';
const WOOD_DARK = '#7a5130';
const WOOD_LIGHT = '#d9a66a';
const INK = '#1b130c';

const stars = Array.from({ length: 70 }, (_, i) => ({ x: hash01(i) * WORLD_W * 2, y: hash01(i + 99) * 120, r: 0.4 + hash01(i + 7) * 1.2, tw: hash01(i + 3) }));

export const tungtung: RunnerTheme = {
  id: 'tungtung',
  name: 'Tung Tung',
  description: 'A wooden hero with a bat, racing through a lantern-lit night market.',
  hud: { text: '#fff3dc', dim: 'rgba(255, 243, 220, 0.55)', accent: '#f2b45a', panel: 'rgba(20, 14, 30, 0.55)' },
  names: { runner: 'Tung Tung', ground: 'drums & crates', flyer: 'bats' },

  drawBackground(ctx, f) {
    const sky = ctx.createLinearGradient(0, 0, 0, GROUND_Y);
    sky.addColorStop(0, '#120d24');
    sky.addColorStop(0.62, '#2b1d3f');
    sky.addColorStop(1, '#5b3446');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);

    // Stars (barely move) and a crescent moon.
    for (const s of stars) {
      const x = (((s.x - f.distance * 0.02) % (WORLD_W * 2)) + WORLD_W * 2) % (WORLD_W * 2);
      if (x > WORLD_W) continue;
      ctx.globalAlpha = 0.45 + 0.4 * Math.sin(f.tick / 30 + s.tw * 6);
      ctx.fillStyle = '#fff6e0';
      ctx.beginPath();
      ctx.arc(x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#f9e7bd';
    ctx.beginPath();
    ctx.arc(660, 52, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1230';
    ctx.beginPath();
    ctx.arc(670, 46, 18, 0, Math.PI * 2);
    ctx.fill();

    // Distant rooftops and domes (slow parallax).
    const far = f.distance * 0.18;
    ctx.fillStyle = '#24183a';
    for (let i = -1; i < 9; i++) {
      const base = Math.floor(far / 120) + i;
      const x = base * 120 - far;
      const h = 34 + hash01(base) * 40;
      ctx.fillRect(x, GROUND_Y - h, 96, h);
      if (hash01(base + 5) > 0.55) {
        ctx.beginPath();
        ctx.arc(x + 48, GROUND_Y - h, 22, Math.PI, 0);
        ctx.fill();
        ctx.fillRect(x + 46, GROUND_Y - h - 34, 4, 14);
      }
      // Lit windows
      ctx.fillStyle = 'rgba(255, 200, 120, 0.55)';
      for (let w = 0; w < 3; w++) if (hash01(base * 3 + w) > 0.5) ctx.fillRect(x + 14 + w * 26, GROUND_Y - h + 12, 7, 9);
      ctx.fillStyle = '#24183a';
    }

    // String of lanterns (mid parallax).
    const mid = f.distance * 0.45;
    ctx.strokeStyle = 'rgba(255, 220, 170, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = -40; x <= WORLD_W + 40; x += 20) {
      const wx = x + (mid % 160);
      const y = 70 + Math.sin(((wx + mid) / 160) * Math.PI * 2) * 6;
      if (x === -40) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    for (let i = -1; i < 7; i++) {
      const k = Math.floor(mid / 160) + i;
      const x = k * 160 - mid + 80;
      const y = 74;
      const hue = ['#f2b45a', '#ef7d5a', '#f6d36b'][Math.floor(hash01(k) * 3)];
      ctx.fillStyle = 'rgba(255, 190, 90, 0.18)';
      ctx.beginPath();
      ctx.arc(x, y + 8, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = hue;
      roundRect(ctx, x - 6, y, 12, 16, 5);
      ctx.fill();
      ctx.fillStyle = INK;
      ctx.fillRect(x - 3, y - 2, 6, 3);
    }
  },

  drawGround(ctx, f) {
    const g = ctx.createLinearGradient(0, GROUND_Y, 0, WORLD_H);
    g.addColorStop(0, '#3b2a22');
    g.addColorStop(1, '#1d140f');
    ctx.fillStyle = g;
    ctx.fillRect(0, GROUND_Y, WORLD_W, WORLD_H - GROUND_Y);
    ctx.fillStyle = '#8e6a45';
    ctx.fillRect(0, GROUND_Y, WORLD_W, 2);
    // Cobbles
    const off = f.distance % 40;
    ctx.fillStyle = 'rgba(255, 230, 190, 0.08)';
    for (let x = -off; x < WORLD_W; x += 40) {
      roundRect(ctx, x + 4, GROUND_Y + 8, 26, 6, 3);
      ctx.fill();
      roundRect(ctx, x + 22, GROUND_Y + 22, 22, 5, 2.5);
      ctx.fill();
    }
  },

  drawObstacle(ctx, o) {
    if (o.kind >= 2) return drawBat(ctx, o.x, o.y, o.w, o.h, o.tick, o.seed);
    const unit = o.w / o.n;
    for (let i = 0; i < o.n; i++) {
      const x = o.x + i * unit;
      if (o.kind === 0) drawDrum(ctx, x + 1, o.y, unit - 2, o.h, o.seed + i);
      else drawCrates(ctx, x + 1, o.y, unit - 2, o.h, o.seed + i);
    }
  },

  drawPlayer(ctx, p) {
    const { x, y, w, h, ducking, airborne, dead, tick } = p;
    const run = airborne || dead ? 0 : Math.sin(tick * 0.55);
    // Legs
    ctx.strokeStyle = WOOD_DARK;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const hip = y + h - 9;
    const footY = y + h;
    ctx.beginPath();
    if (airborne) {
      ctx.moveTo(x + w * 0.38, hip);
      ctx.lineTo(x + w * 0.3, footY - 3);
      ctx.moveTo(x + w * 0.62, hip);
      ctx.lineTo(x + w * 0.74, footY - 5);
    } else {
      ctx.moveTo(x + w * 0.38, hip);
      ctx.lineTo(x + w * 0.38 + run * 7, footY);
      ctx.moveTo(x + w * 0.62, hip);
      ctx.lineTo(x + w * 0.62 - run * 7, footY);
    }
    ctx.stroke();

    // Log body
    const bodyH = h - 9;
    const g = ctx.createLinearGradient(x, 0, x + w, 0);
    g.addColorStop(0, WOOD_DARK);
    g.addColorStop(0.35, WOOD);
    g.addColorStop(0.75, WOOD_LIGHT);
    g.addColorStop(1, WOOD);
    ctx.fillStyle = g;
    roundRect(ctx, x + 3, y, w - 6, bodyH, ducking ? 12 : 14);
    ctx.fill();
    ctx.strokeStyle = 'rgba(60, 35, 15, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    for (let i = 1; i <= 3; i++) {
      const gx = x + 3 + ((w - 6) * i) / 4;
      ctx.moveTo(gx, y + 6);
      ctx.bezierCurveTo(gx - 3, y + bodyH * 0.4, gx + 3, y + bodyH * 0.6, gx - 1, y + bodyH - 4);
    }
    ctx.stroke();
    // Top ring of the log
    ctx.fillStyle = WOOD_LIGHT;
    ctx.beginPath();
    ctx.ellipse(x + w / 2, y + 3, (w - 10) / 2, 3, 0, 0, Math.PI * 2);
    ctx.fill();

    // Face
    const eyeY = y + (ducking ? bodyH * 0.38 : bodyH * 0.3);
    const ex1 = x + w * 0.46;
    const ex2 = x + w * 0.74;
    if (dead) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      for (const ex of [ex1, ex2]) {
        ctx.beginPath();
        ctx.moveTo(ex - 3.5, eyeY - 3.5);
        ctx.lineTo(ex + 3.5, eyeY + 3.5);
        ctx.moveTo(ex + 3.5, eyeY - 3.5);
        ctx.lineTo(ex - 3.5, eyeY + 3.5);
        ctx.stroke();
      }
    } else {
      for (const ex of [ex1, ex2]) {
        ctx.fillStyle = '#fffaf0';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY, 5, ducking ? 3.2 : 5.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.beginPath();
        ctx.arc(ex + 1.6, eyeY + 0.5, 2.3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ex1 - 5, eyeY - 8);
      ctx.lineTo(ex1 + 4, eyeY - 6.5);
      ctx.moveTo(ex2 - 4, eyeY - 6.5);
      ctx.lineTo(ex2 + 5, eyeY - 8);
      ctx.stroke();
    }
    ctx.fillStyle = INK;
    ctx.beginPath();
    ctx.ellipse(x + w * 0.62, eyeY + (ducking ? 8 : 12), dead ? 3 : 4, dead ? 1.4 : 2.4, 0, 0, Math.PI * 2);
    ctx.fill();

    // Arm + bat
    const shoulderX = x + w * 0.3;
    const shoulderY = y + bodyH * 0.55;
    const swing = airborne ? -0.9 : ducking ? 0.2 : -0.5 + run * 0.15;
    ctx.save();
    ctx.translate(shoulderX, shoulderY);
    ctx.rotate(swing);
    ctx.strokeStyle = WOOD_DARK;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-8, -8);
    ctx.stroke();
    ctx.fillStyle = '#e3c08c';
    ctx.strokeStyle = '#6d4523';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-8, -8);
    ctx.lineTo(-11, -10);
    ctx.lineTo(-24, -34);
    ctx.quadraticCurveTo(-24, -42, -17, -40);
    ctx.lineTo(-6, -11);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  },
};

function drawDrum(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const body = ['#8f2f2a', '#9d5a1f', '#5f3a78'][Math.floor(hash01(seed) * 3)];
  ctx.fillStyle = body;
  roundRect(ctx, x, y + 4, w, h - 4, 4);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(x + 3, y + 8, 3, h - 12);
  ctx.strokeStyle = '#e2b867';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const zx = x + (w / 3) * i;
    ctx.moveTo(zx, y + 8);
    ctx.lineTo(zx + w / 6, y + h - 6);
    ctx.lineTo(zx + w / 3, y + 8);
  }
  ctx.stroke();
  ctx.fillStyle = '#f3e2c0';
  ctx.beginPath();
  ctx.ellipse(x + w / 2, y + 5, w / 2, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#6b4425';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawCrates(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, seed: number) {
  const boxes = 2;
  const bh = h / boxes;
  for (let i = 0; i < boxes; i++) {
    const by = y + i * bh;
    const inset = i === 0 ? 2 + hash01(seed) * 2 : 0;
    ctx.fillStyle = i === 0 ? '#9b6a3c' : '#8a5c33';
    ctx.fillRect(x + inset, by, w - inset * 2, bh - 1);
    ctx.strokeStyle = '#4e321b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(x + inset + 0.75, by + 0.75, w - inset * 2 - 1.5, bh - 2.5);
    ctx.beginPath();
    ctx.moveTo(x + inset + 2, by + 2);
    ctx.lineTo(x + w - inset - 2, by + bh - 3);
    ctx.stroke();
  }
}

function drawBat(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, tick: number, seed: number) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const flap = Math.sin(tick * 0.4 + seed);
  ctx.fillStyle = '#1a1022';
  ctx.strokeStyle = 'rgba(255, 180, 120, 0.35)';
  ctx.lineWidth = 1;
  for (const dir of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.quadraticCurveTo(cx + dir * w * 0.25, cy - h * (0.9 + flap * 0.5), cx + dir * w * 0.5, cy - h * 0.1 * flap);
    ctx.quadraticCurveTo(cx + dir * w * 0.36, cy + h * 0.1, cx + dir * w * 0.3, cy + h * 0.25);
    ctx.quadraticCurveTo(cx + dir * w * 0.18, cy + h * 0.05, cx + dir * w * 0.1, cy + h * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.ellipse(cx, cy + 2, w * 0.1, h * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb35a';
  ctx.beginPath();
  ctx.arc(cx - 2.5, cy - 1, 1.4, 0, Math.PI * 2);
  ctx.arc(cx + 2.5, cy - 1, 1.4, 0, Math.PI * 2);
  ctx.fill();
}
