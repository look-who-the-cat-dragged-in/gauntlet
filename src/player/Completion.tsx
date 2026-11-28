import { Copy, MapPin, Navigation } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { mediaUrl } from '../lib/backend';
import { fmtDuration, secondsBetween } from '../lib/format';
import { Button, Markdown, useToast } from '../ui';
import type { Board, CompleteInfo, Finale } from './api';
import s from './player.module.css';

/** 38.2611 → 38°15'40.0"N — the format Google Maps shows under a dropped pin. */
export function toDms(value: number, axis: 'lat' | 'lng'): string {
  const hemi = axis === 'lat' ? (value >= 0 ? 'N' : 'S') : value >= 0 ? 'E' : 'W';
  const abs = Math.abs(value);
  let d = Math.floor(abs);
  let m = Math.floor((abs - d) * 60);
  let sec = Math.round(((abs - d) * 60 - m) * 600) / 10;
  if (sec >= 60) {
    sec = 0;
    m += 1;
  }
  if (m >= 60) {
    m = 0;
    d += 1;
  }
  return `${d}°${String(m).padStart(2, '0')}'${sec.toFixed(1).padStart(4, '0')}"${hemi}`;
}

export function Completion({ title, body, image, startedAt, completedAt, finale, board, teamName }: CompleteInfo & { board?: Board | null; teamName?: string }) {
  const total = secondsBetween(startedAt, completedAt ?? undefined);
  // Who did what: a little scoreboard for the bragging rights.
  const tally = new Map<string, number>();
  for (const item of board?.items ?? []) if (item.solved && item.solvedBy && item.solvedBy !== 'gm') tally.set(item.solvedBy, (tally.get(item.solvedBy) ?? 0) + 1);
  const scores = [...tally.entries()].sort((a, b) => b[1] - a[1]);

  return (
    <div className={s.complete}>
      <Confetti />
      <div className={s.completeInner}>
        <div className={s.completeEyebrow}>{teamName ? `${teamName} · the end` : 'The end'}</div>
        <h1 className={s.completeTitle}>{title}</h1>
        <Markdown className={s.completeBody} text={body} />
        {finale && <FinaleCard finale={finale} />}
        {image && <img className={s.completeImage} src={mediaUrl(image)} alt="" />}
        {(total != null || scores.length > 1) && (
          <div className={s.completeStats}>
            {total != null && (
              <div>
                <b>{fmtDuration(total)}</b>start to finish
              </div>
            )}
            {scores.length > 1 &&
              scores.map(([name, n]) => (
                <div key={name}>
                  <b>{n}</b>solved by {name}
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FinaleCard({ finale }: { finale: Finale }) {
  const toast = useToast();
  const decimal = `${finale.lat.toFixed(6)}, ${finale.lng.toFixed(6)}`;
  const dms = `${toDms(finale.lat, 'lat')} ${toDms(finale.lng, 'lng')}`;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${finale.lat},${finale.lng}`)}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(decimal);
      toast({ title: 'Copied', body: 'Paste it into Google Maps.', tone: 'success' });
    } catch {
      toast({ title: 'Couldn’t copy', body: decimal, tone: 'info' });
    }
  };
  return (
    <div className={s.finale}>
      <div className={s.finaleKicker}>
        <MapPin /> {finale.label || 'Your prize is here'}
      </div>
      <div className={s.finaleCoords}>{decimal}</div>
      <div className={s.finaleDms}>{dms}</div>
      {finale.note && <Markdown className={s.finaleNote} text={finale.note} />}
      <div className={s.finaleActions}>
        <Button icon={<Copy />} onClick={copy}>
          Copy coordinates
        </Button>
        {finale.mapLink && (
          <a className={s.finaleLink} href={maps} target="_blank" rel="noreferrer">
            <Navigation /> Open in Google Maps
          </a>
        )}
      </div>
    </div>
  );
}

/** A single, gentle burst of gold confetti. */
function Confetti() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const resize = () => {
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
    };
    resize();
    window.addEventListener('resize', resize);
    const colors = ['#f2b45a', '#f7cd84', '#e9965a', '#f4efe4', '#74d19c'];
    const parts = Array.from({ length: 160 }, () => ({
      x: window.innerWidth / 2 + (Math.random() - 0.5) * 120,
      y: window.innerHeight * 0.42,
      vx: (Math.random() - 0.5) * 13,
      vy: -Math.random() * 15 - 5,
      r: Math.random() * Math.PI,
      vr: (Math.random() - 0.5) * 0.3,
      w: 5 + Math.random() * 6,
      h: 8 + Math.random() * 8,
      c: colors[Math.floor(Math.random() * colors.length)],
    }));
    let raf = 0;
    let frames = 0;
    const tick = () => {
      frames++;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      for (const p of parts) {
        p.vy += 0.32;
        p.vx *= 0.99;
        p.x += p.vx;
        p.y += p.vy;
        p.r += p.vr;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.r);
        ctx.globalAlpha = Math.max(0, 1 - frames / 260);
        ctx.fillStyle = p.c;
        ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h * Math.abs(Math.cos(p.r * 2)));
        ctx.restore();
      }
      if (frames < 270) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, []);
  return <canvas ref={ref} className={s.confetti} aria-hidden />;
}
