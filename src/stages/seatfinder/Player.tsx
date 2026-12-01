import { Clock, Play, RotateCcw, Users } from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react';
import { hash31 } from '../../lib/prng';
import { Button } from '../../ui';
import { useRaf } from '../shared/play';
import type { ActResult, PlayerStageProps } from '../types';
import type { Scene, SeatView } from './index';
import { H, oddSpots, seatSpots, W, type Spot } from './layout';
import { clampChaos, seatPhase } from './sim';
import g from '../shared/games.module.css';
import s from './seatfinder.module.css';

interface Claim {
  i: number;
  t: number;
}
interface Finish extends ActResult {
  passed?: boolean;
  reason?: string;
  level?: number;
}

const PALETTE = ['#e4572e', '#f3a712', '#29bf12', '#17bebb', '#2e86de', '#5f27cd', '#c44569', '#8395a7', '#222f3e', '#6ab04c'];
const SKIN = ['#ffe0c7', '#f9cfa8', '#eab38a', '#d39a6a', '#b07a4f', '#8a5a37'];
const HAIR = ['#1f1a17', '#4a2f1f', '#7a4b2a', '#e3b25a', '#c9c9c9', '#b8322d'];
const REASONS: Record<string, string> = {
  taken: 'Somebody sat down first.',
  not_enough: 'Time’s up — not everyone got a seat.',
  bad_time: 'The clock got confused. Try that level again.',
};

export default function SeatFinderPlayer({ view, act, complete }: PlayerStageProps<SeatView>) {
  const [level, setLevel] = useState(view.level);
  const [run, setRun] = useState<{ seed: number; started: number } | null>(null);
  const [claims, setClaims] = useState<Claim[]>([]);
  const [msg, setMsg] = useState<{ text: string; tone: 'good' | 'bad' | 'info' } | null>(null);
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const canvas = useRef<HTMLCanvasElement>(null);
  const flashes = useRef<{ x: number; y: number; at: number; ok: boolean }[]>([]);
  const finishing = useRef(false);

  const lv = view.levels[Math.min(level, view.levels.length - 1)];
  const chaos = clampChaos(lv?.chaos ?? 1);
  const seats = useMemo(() => (lv ? seatSpots(lv.scene, lv.seats) : []), [lv]);
  const odd = useMemo(() => (lv ? oddSpots(lv.scene, lv.oddSpots) : []), [lv]);
  const elapsed = run ? performance.now() - run.started : 0;
  const left = lv ? Math.max(0, lv.seconds * 1000 - elapsed) : 0;

  const start = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await act<ActResult & { seed?: number; level?: number }>('start');
      if (!r.ok || r.seed == null) return;
      setLevel(r.level ?? level);
      setClaims([]);
      finishing.current = false;
      flashes.current = [];
      setRun({ seed: r.seed, started: performance.now() });
    } finally {
      setBusy(false);
    }
  };

  const finish = async (final: Claim[]) => {
    if (finishing.current) return;
    finishing.current = true;
    setRun(null);
    const r = await act<Finish>('finish', { claims: final });
    if (r.solved) {
      setMsg({ text: 'Everyone’s sitting down. Incredible.', tone: 'good' });
      window.setTimeout(complete, 1200);
    } else if (r.passed) {
      setLevel(r.level ?? level + 1);
      setMsg({ text: `Seated! On to the next one.`, tone: 'good' });
    } else {
      setMsg({ text: REASONS[r.reason ?? ''] ?? 'Not this time.', tone: 'bad' });
    }
  };

  // Time's up.
  useEffect(() => {
    if (!run || !lv) return;
    const t = window.setTimeout(() => void finish(claims), Math.max(0, lv.seconds * 1000 - (performance.now() - run.started)));
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run, lv, claims]);

  // Draw every frame while a level is running (and once when it isn't).
  const lastTick = useRef(0);
  useRaf(!!run, (ms) => {
    draw();
    // Re-render the HUD (timer) four times a second, not every frame.
    if (Math.floor(ms / 250) !== lastTick.current) {
      lastTick.current = Math.floor(ms / 250);
      tick((n) => (n + 1) % 1000);
    }
  });
  useEffect(() => draw());

  function draw() {
    const c = canvas.current;
    const ctx = c?.getContext('2d');
    if (!c || !ctx || !lv) return;
    const t = run ? performance.now() - run.started : 0;
    const seed = run?.seed ?? 1;
    drawScene(ctx, lv.scene);
    // Odd spots are just scenery (drawn in drawScene) unless claimed.
    odd.forEach((o, k) => {
      const mine = claims.some((x) => x.i === lv.seats + k);
      if (mine) drawReserved(ctx, o, claims.findIndex((x) => x.i === lv.seats + k));
    });
    seats.forEach((sp, i) => {
      const mine = claims.findIndex((x) => x.i === i);
      drawSeat(ctx, sp, lv.scene);
      if (mine >= 0) return drawReserved(ctx, sp, mine);
      if (!run) return drawPerson(ctx, sp.x + sp.w / 2, sp.y + sp.h / 2 - 6, hash31(i + 1), 1);
      const ph = seatPhase(seed, i, t, chaos);
      const cx = sp.x + sp.w / 2;
      const cy = sp.y + sp.h / 2 - 6;
      if (!ph.free) drawPerson(ctx, cx, cy, hash31(i * 97 + ph.k), 1);
      else {
        const since = t - ph.from;
        const until = ph.to - t;
        if (since < 700) {
          const k = since / 700;
          drawPerson(ctx, cx + sp.out[0] * 90 * k, cy + sp.out[1] * 90 * k, hash31(i * 97 + ph.k - 1), 1 - k * 0.7);
        }
        if (until < 650) {
          const k = until / 650;
          drawPerson(ctx, cx + sp.out[0] * 110 * k, cy + sp.out[1] * 110 * k, hash31(i * 97 + ph.k + 1), 1);
        }
      }
    });
    // The crowd: people milling about, getting in the way.
    if (run) {
      const n = chaos * 4;
      for (let k = 0; k < n; k++) {
        const r = hash31(seed + k * 31);
        const speed = 0.04 + (r % 100) / 1400;
        const x = ((((r % 1000) + t * speed * (k % 2 ? 1 : -1)) % 1100) + 1100) % 1100 - 50;
        const y = lv.scene === 'subway' ? 190 + (r % 200) : lv.scene === 'restaurant' ? 170 + (r % 340) : 60 + (r % 460);
        drawPerson(ctx, x, y + Math.sin(t / 300 + k) * 6, r, 1, true);
      }
    }
    const now = performance.now();
    flashes.current = flashes.current.filter((f) => now - f.at < 600);
    for (const f of flashes.current) {
      ctx.strokeStyle = f.ok ? '#29bf12' : '#e4572e';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(f.x, f.y, 20 + (now - f.at) / 12, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const onTap = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!run || !lv || finishing.current) return;
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    const y = ((e.clientY - r.top) / r.height) * H;
    const t = Math.round(performance.now() - run.started);
    const hit = (sp: Spot) => x >= sp.x - 8 && x <= sp.x + sp.w + 8 && y >= sp.y - 14 && y <= sp.y + sp.h + 8;
    const oi = odd.findIndex(hit);
    const si = seats.findIndex(hit);
    const idx = si >= 0 ? si : oi >= 0 ? lv.seats + oi : -1;
    if (idx < 0 || claims.some((c) => c.i === idx)) return;
    const free = idx >= lv.seats || seatPhase(run.seed, idx, t, chaos).free;
    flashes.current.push({ x, y, at: performance.now(), ok: free });
    if (!free) return;
    if (idx >= lv.seats) setMsg({ text: `…I guess you could sit on ${odd[oi].odd}?`, tone: 'info' });
    const next = [...claims, { i: idx, t }];
    setClaims(next);
    if (next.length >= lv.need) void finish(next);
  };

  if (!lv) return <p>No levels yet.</p>;
  return (
    <div className={g.stack}>
      <div className={s.hud}>
        <span className={s.level}>
          Level {level + 1}/{view.levels.length} · <b>{lv.name}</b>
        </span>
        <span className={s.party} aria-label={`${claims.length} of ${lv.need} seats`}>
          <Users size={15} />
          {Array.from({ length: lv.need }, (_, k) => (
            <i key={k} className={k < claims.length ? s.sat : ''} />
          ))}
        </span>
        <span className={s.timer}>
          <Clock size={15} /> {run ? Math.ceil(left / 1000) : lv.seconds}s
        </span>
      </div>
      {run && <div className={s.timebar} style={{ width: `${(left / (lv.seconds * 1000)) * 100}%` }} />}
      <div className={s.stage}>
        <canvas ref={canvas} width={W} height={H} className={s.canvas} onPointerDown={onTap} />
        {!run && (
          <div className={s.overlay}>
            <p className={g.big}>{lv.name}</p>
            <p>
              Find <b>{lv.need}</b> seat{lv.need === 1 ? '' : 's'} for {view.party} in <b>{lv.seconds}s</b>. Tap a seat the moment it’s empty.
            </p>
            <Button variant="primary" size="lg" icon={msg?.tone === 'bad' ? <RotateCcw /> : <Play />} onClick={start} loading={busy}>
              {msg?.tone === 'bad' ? 'Try again' : 'Go'}
            </Button>
          </div>
        )}
      </div>
      {msg && <div className={[g.banner, g[msg.tone]].join(' ')}>{msg.text}</div>}
    </div>
  );
}

/* ---------- drawing (plain canvas: dozens of people at 60fps) ---------- */

function drawScene(ctx: CanvasRenderingContext2D, scene: Scene) {
  if (scene === 'subway') {
    ctx.fillStyle = '#cfd8dc';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#90a4ae';
    for (let x = 140; x < 900; x += 190) {
      ctx.fillRect(x, 10, 120, 60);
      ctx.fillRect(x, H - 70, 120, 60);
    }
    ctx.fillStyle = '#9ccc65';
    ctx.fillRect(0, 150, W, 8);
    ctx.fillRect(0, H - 158, W, 8);
    ctx.fillStyle = '#b0bec5';
    ctx.fillRect(0, 170, W, 220);
    ctx.fillStyle = '#78909c';
    for (let x = 220; x < 900; x += 220) ctx.fillRect(x, 160, 6, 240);
    ctx.fillStyle = '#607d8b';
    ctx.fillRect(10, 200, 30, 160);
    ctx.fillRect(W - 40, 200, 30, 160);
    // the giant suitcase & the step (odd spots)
    ctx.fillStyle = '#c44569';
    ctx.fillRect(905, 255, 56, 46);
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(40, 270, 50, 34);
  } else if (scene === 'restaurant') {
    ctx.fillStyle = '#f3e5c8';
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = '#8d6e63';
    ctx.fillRect(100, 40, 720, 46);
    ctx.fillStyle = '#5d4037';
    for (let t = 0; t < 6; t++) ctx.fillRect(160 + (t % 3) * 280 - 30, 290 + Math.floor(t / 3) * 150, 60, 50);
    ctx.fillStyle = '#795548';
    ctx.fillRect(920, 120, 50, 42);
    ctx.fillStyle = '#bcaaa4';
    for (let k = 0; k < 4; k++) ctx.fillRect(30, 470 + k * 8, 70, 6);
    ctx.fillStyle = '#a1887f';
    ctx.beginPath();
    ctx.ellipse(882, 495, 22, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e53935';
    for (let x = 60; x < W; x += 140) {
      ctx.beginPath();
      ctx.ellipse(x, 18, 14, 18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.fillStyle = '#9ccc65';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#e8d8a8';
    ctx.lineWidth = 50;
    ctx.beginPath();
    ctx.moveTo(-20, 360);
    ctx.bezierCurveTo(300, 200, 700, 520, 1020, 300);
    ctx.stroke();
    ctx.fillStyle = '#4fc3f7';
    ctx.beginPath();
    ctx.ellipse(500, 270, 70, 30, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(820, 110, 90, 30);
    ctx.beginPath();
    ctx.ellipse(120, 490, 30, 20, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const [x, y] of [[880, 70], [940, 90], [60, 200], [960, 480], [250, 520]] as const) {
      ctx.fillStyle = '#f8bbd0';
      ctx.beginPath();
      ctx.arc(x, y, 34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawSeat(ctx: CanvasRenderingContext2D, sp: Spot, scene: Scene) {
  ctx.fillStyle = scene === 'subway' ? '#3949ab' : scene === 'restaurant' ? '#a1887f' : '#8d6e63';
  ctx.beginPath();
  rrect(ctx, sp.x, sp.y, sp.w, sp.h, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff22';
  ctx.fillRect(sp.x + 4, sp.y + 4, sp.w - 8, 6);
}

function drawReserved(ctx: CanvasRenderingContext2D, sp: Spot, n: number) {
  ctx.fillStyle = '#ffd23f';
  ctx.beginPath();
  rrect(ctx, sp.x - 2, sp.y - 2, sp.w + 4, sp.h + 4, 9);
  ctx.fill();
  ctx.fillStyle = '#4a3300';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(n >= 0 ? String(n + 1) : '★', sp.x + sp.w / 2, sp.y + sp.h / 2);
}

function drawPerson(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, alpha: number, standing = false) {
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = PALETTE[r % PALETTE.length];
  ctx.beginPath();
  rrect(ctx, x - 15, y - 2 + (standing ? 4 : 0), 30, standing ? 34 : 26, 10);
  ctx.fill();
  ctx.fillStyle = SKIN[(r >> 3) % SKIN.length];
  ctx.beginPath();
  ctx.arc(x, y - 12, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = HAIR[(r >> 6) % HAIR.length];
  ctx.beginPath();
  ctx.arc(x, y - 16, 12, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
}

/** roundRect where supported (Safari 16+), a plain rectangle elsewhere. */
function rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}
