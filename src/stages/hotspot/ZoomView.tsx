import { Minus, Plus, RotateCcw } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode, type WheelEvent } from 'react';
import s from './hotspot.module.css';

/**
 * A picture you can pinch, drag and wheel-zoom, that reports taps in image
 * coordinates (0–1). One finger pans once zoomed in; two fingers zoom;
 * a quick tap that barely moves is a tap.
 */
export function ZoomView({ src, ratio, onTap, children }: { src: string; ratio: number; onTap: (x: number, y: number) => void; children?: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ k: 1, x: 0, y: 0 });
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ k: number; x: number; y: number; d: number; mx: number; my: number } | null>(null);
  const tap = useRef<{ x: number; y: number; t: number; id: number } | null>(null);

  const clamp = (v: { k: number; x: number; y: number }) => {
    const w = box.current?.clientWidth ?? 1;
    const h = box.current?.clientHeight ?? 1;
    const k = Math.max(1, Math.min(10, v.k));
    return { k, x: Math.min(0, Math.max(w - w * k, v.x)), y: Math.min(0, Math.max(h - h * k, v.y)) };
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const r = box.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomAt = (px: number, py: number, k: number) =>
    setView((v) => {
      const nk = Math.max(1, Math.min(10, k));
      return clamp({ k: nk, x: px - ((px - v.x) / v.k) * nk, y: py - ((py - v.y) / v.k) * nk });
    });

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = local(e);
    pts.current.set(e.pointerId, p);
    tap.current = pts.current.size === 1 ? { ...p, t: performance.now(), id: e.pointerId } : null;
    startGesture();
  };
  const startGesture = () => {
    const list = [...pts.current.values()];
    const mx = list.reduce((a, b) => a + b.x, 0) / list.length;
    const my = list.reduce((a, b) => a + b.y, 0) / list.length;
    const d = list.length > 1 ? Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y) : 0;
    gesture.current = { k: view.k, x: view.x, y: view.y, d, mx, my };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!pts.current.has(e.pointerId) || !gesture.current) return;
    pts.current.set(e.pointerId, local(e));
    const list = [...pts.current.values()];
    const g = gesture.current;
    const mx = list.reduce((a, b) => a + b.x, 0) / list.length;
    const my = list.reduce((a, b) => a + b.y, 0) / list.length;
    if (list.length > 1 && g.d > 0) {
      const d = Math.hypot(list[0].x - list[1].x, list[0].y - list[1].y);
      const k = Math.max(1, Math.min(10, (g.k * d) / g.d));
      setView(clamp({ k, x: mx - ((g.mx - g.x) / g.k) * k, y: my - ((g.my - g.y) / g.k) * k }));
    } else {
      setView(clamp({ k: g.k, x: g.x + (mx - g.mx), y: g.y + (my - g.my) }));
    }
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const p = local(e);
    const t = tap.current;
    pts.current.delete(e.pointerId);
    if (t && t.id === e.pointerId && Math.hypot(p.x - t.x, p.y - t.y) < 8 && performance.now() - t.t < 450) {
      const w = box.current!.clientWidth;
      const h = box.current!.clientHeight;
      onTap((p.x - view.x) / view.k / w, (p.y - view.y) / view.k / h);
    }
    tap.current = null;
    startGesture();
  };
  const wheel = (e: WheelEvent<HTMLDivElement>) => {
    const p = local(e);
    zoomAt(p.x, p.y, view.k * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
  };

  return (
    <div className={s.zoomWrap}>
      <div ref={box} className={s.zoom} style={{ aspectRatio: String(ratio) }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
        <div className={s.layer} style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <img src={src} alt="" draggable={false} />
          {children}
        </div>
      </div>
      <div className={s.zoomBtns}>
        <button onClick={() => zoomAt((box.current?.clientWidth ?? 0) / 2, (box.current?.clientHeight ?? 0) / 2, view.k * 1.5)} aria-label="Zoom in">
          <Plus />
        </button>
        <button onClick={() => zoomAt((box.current?.clientWidth ?? 0) / 2, (box.current?.clientHeight ?? 0) / 2, view.k / 1.5)} aria-label="Zoom out">
          <Minus />
        </button>
        <button onClick={() => setView({ k: 1, x: 0, y: 0 })} aria-label="Reset zoom">
          <RotateCcw />
        </button>
      </div>
    </div>
  );
}
