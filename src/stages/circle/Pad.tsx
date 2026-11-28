import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react';
import { circleScore, type CircleScore } from './score';
import s from './circle.module.css';

export type Point = [number, number];

/**
 * A square drawing pad. Calls `onStroke` with the raw points (CSS pixels)
 * when the finger/mouse lifts. While drawing, `onLive` gets the local score
 * and the stroke is tinted by how far each bit strays from round.
 */
export function Pad({ onStroke, onLive, disabled }: { onStroke: (pts: Point[]) => void; onLive?: (s: CircleScore | null) => void; disabled?: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const pts = useRef<Point[]>([]);
  const drawing = useRef(false);
  const [size, setSize] = useState(0);

  useEffect(() => {
    const el = canvas.current?.parentElement;
    if (!el) return;
    const measure = () => setSize(Math.floor(el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const paint = useCallback(
    (final?: CircleScore | null) => {
      const c = canvas.current;
      if (!c || !size) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (c.width !== size * dpr) {
        c.width = size * dpr;
        c.height = size * dpr;
      }
      const ctx = c.getContext('2d')!;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size, size);
      // A faint centre dot, as a fair starting hint (in the theme's muted text colour).
      const ink = getComputedStyle(c).color;
      ctx.globalAlpha = 0.5;
      ctx.fillStyle = ink;
      ctx.beginPath();
      ctx.arc(size / 2, size / 2, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      const p = pts.current;
      if (p.length < 2) return;
      // Tint by distance from the running centre/radius.
      let cx = 0;
      let cy = 0;
      for (const [x, y] of p) {
        cx += x;
        cy += y;
      }
      cx /= p.length;
      cy /= p.length;
      let R = 0;
      for (const [x, y] of p) R += Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
      R /= p.length;
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 1; i < p.length; i++) {
        const r = Math.sqrt((p[i][0] - cx) ** 2 + (p[i][1] - cy) ** 2);
        const err = R > 0 ? Math.min(1, (Math.abs(r - R) / R) * 6) : 0;
        const hue = 140 - err * 140; // green → red
        ctx.strokeStyle = `hsl(${hue} 70% 62%)`;
        ctx.beginPath();
        ctx.moveTo(p[i - 1][0], p[i - 1][1]);
        ctx.lineTo(p[i][0], p[i][1]);
        ctx.stroke();
      }
      if (final && final.reason == null && final.radius) {
        ctx.setLineDash([4, 6]);
        ctx.lineWidth = 1;
        ctx.globalAlpha = 0.45;
        ctx.strokeStyle = ink;
        ctx.beginPath();
        ctx.arc(cx, cy, final.radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
    },
    [size],
  );

  useEffect(() => paint(), [paint]);

  const pos = (e: { clientX: number; clientY: number }): Point => {
    const r = canvas.current!.getBoundingClientRect();
    return [Math.round((e.clientX - r.left) * 10) / 10, Math.round((e.clientY - r.top) * 10) / 10];
  };

  const down = (e: PointerEvent<HTMLCanvasElement>) => {
    if (disabled || !e.isPrimary) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawing.current = true;
    pts.current = [pos(e)];
    onLive?.(null);
    paint();
  };
  const move = (e: PointerEvent<HTMLCanvasElement>) => {
    if (!drawing.current) return;
    const events = typeof e.nativeEvent.getCoalescedEvents === 'function' ? e.nativeEvent.getCoalescedEvents() : [e.nativeEvent];
    for (const ev of events) {
      const p = pos(ev);
      const last = pts.current[pts.current.length - 1];
      if (!last || Math.abs(p[0] - last[0]) + Math.abs(p[1] - last[1]) >= 1.5) pts.current.push(p);
    }
    if (pts.current.length > 4000) pts.current = pts.current.slice(0, 4000);
    if (pts.current.length % 4 === 0) onLive?.(circleScore(pts.current));
    paint();
  };
  const up = () => {
    if (!drawing.current) return;
    drawing.current = false;
    const final = circleScore(pts.current);
    onLive?.(final);
    paint(final);
    onStroke(pts.current.slice());
  };

  return (
    <div className={s.padWrap} style={{ height: size || undefined }}>
      <canvas
        ref={canvas}
        className={[s.pad, disabled && s.padOff].filter(Boolean).join(' ')}
        style={{ width: size, height: size }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        aria-label="Drawing pad"
      />
    </div>
  );
}
