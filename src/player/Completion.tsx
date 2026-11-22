import { useEffect, useRef } from 'react';
import { mediaUrl } from '../lib/backend';
import { fmtDuration, secondsBetween } from '../lib/format';
import { Markdown } from '../ui';
import s from './player.module.css';

interface Props {
  title: string;
  body: string;
  image: string | null;
  startedAt: string | null;
  completedAt: string | null;
}

export function Completion({ title, body, image, startedAt, completedAt }: Props) {
  const total = secondsBetween(startedAt, completedAt ?? undefined);
  return (
    <div className={s.complete}>
      <Confetti />
      <div className={s.completeInner}>
        <div className={s.completeEyebrow}>The end</div>
        <h1 className={s.completeTitle}>{title}</h1>
        <Markdown className={s.completeBody} text={body} />
        {image && <img className={s.completeImage} src={mediaUrl(image)} alt="" />}
        {total != null && (
          <div className={s.completeStats}>
            <div>
              <b>{fmtDuration(total)}</b>start to finish
            </div>
          </div>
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
