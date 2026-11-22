import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import s from './Lightbox.module.css';

export interface LightboxImage {
  src: string;
  alt?: string;
  caption?: string;
}

interface View {
  scale: number;
  x: number;
  y: number;
}

const MIN = 1;
const MAX = 8;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Full-screen photo viewer with wheel / pinch / double-tap zoom, pan and swipe. */
export function Lightbox({
  images,
  index,
  onIndexChange,
  onClose,
}: {
  images: LightboxImage[];
  index: number;
  onIndexChange: (i: number) => void;
  onClose: () => void;
}) {
  const [view, setView] = useState<View>({ scale: 1, x: 0, y: 0 });
  const [animate, setAnimate] = useState(false);
  const [dragging, setDragging] = useState(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<{ dist: number; scale: number; mid: { x: number; y: number }; view: View; startX: number; moved: boolean } | null>(null);
  const lastTap = useRef(0);

  const img = images[index];
  const go = useCallback(
    (delta: number) => {
      if (images.length < 2) return;
      onIndexChange((index + delta + images.length) % images.length);
    },
    [images.length, index, onIndexChange],
  );

  useEffect(() => {
    setAnimate(false);
    setView({ scale: 1, x: 0, y: 0 });
  }, [index]);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    rootRef.current?.focus();
    return () => {
      document.body.style.overflow = prev;
    };
  }, []);

  const bounded = useCallback((v: View): View => {
    const el = stageRef.current;
    if (!el || v.scale <= 1) return { scale: Math.max(1, v.scale), x: 0, y: 0 };
    const maxX = (el.clientWidth * (v.scale - 1)) / 2;
    const maxY = (el.clientHeight * (v.scale - 1)) / 2;
    return { scale: v.scale, x: clamp(v.x, -maxX, maxX), y: clamp(v.y, -maxY, maxY) };
  }, []);

  /** Zoom to `next` keeping the screen point (px, py) — relative to stage centre — fixed. */
  const zoomAt = useCallback(
    (next: number, px: number, py: number, base: View) => {
      const scale = clamp(next, MIN, MAX);
      const k = scale / base.scale;
      return bounded({ scale, x: px - (px - base.x) * k, y: py - (py - base.y) * k });
    },
    [bounded],
  );

  const centre = (clientX: number, clientY: number) => {
    const r = stageRef.current!.getBoundingClientRect();
    return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
  };

  useEffect(() => {
    const el = stageRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = centre(e.clientX, e.clientY);
      setAnimate(false);
      setView((v) => zoomAt(v.scale * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0022)), p.x, p.y, v));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const onPointerDown = (e: RPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    setAnimate(false);
    const pts = [...pointers.current.values()];
    if (pts.length === 2) {
      const [a, b] = pts;
      gesture.current = {
        dist: Math.hypot(a.x - b.x, a.y - b.y),
        scale: view.scale,
        mid: centre((a.x + b.x) / 2, (a.y + b.y) / 2),
        view,
        startX: 0,
        moved: true,
      };
    } else if (pts.length === 1) {
      gesture.current = { dist: 0, scale: view.scale, mid: centre(e.clientX, e.clientY), view, startX: e.clientX, moved: false };
      setDragging(true);
    }
  };

  const onPointerMove = (e: RPointerEvent) => {
    if (!pointers.current.has(e.pointerId) || !gesture.current) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    const g = gesture.current;
    if (pts.length >= 2) {
      const [a, b] = pts;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = centre((a.x + b.x) / 2, (a.y + b.y) / 2);
      const zoomed = zoomAt(g.scale * (dist / Math.max(1, g.dist)), g.mid.x, g.mid.y, g.view);
      setView(bounded({ ...zoomed, x: zoomed.x + (mid.x - g.mid.x), y: zoomed.y + (mid.y - g.mid.y) }));
    } else {
      const p = centre(e.clientX, e.clientY);
      const dx = p.x - g.mid.x;
      const dy = p.y - g.mid.y;
      if (Math.abs(dx) + Math.abs(dy) > 4) g.moved = true;
      if (g.view.scale > 1) setView(bounded({ scale: g.view.scale, x: g.view.x + dx, y: g.view.y + dy }));
    }
  };

  const onPointerUp = (e: RPointerEvent) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size === 0) {
      setDragging(false);
      if (g && !g.moved) {
        const now = performance.now();
        if (now - lastTap.current < 300) {
          const p = centre(e.clientX, e.clientY);
          setAnimate(true);
          setView((v) => (v.scale > 1.05 ? { scale: 1, x: 0, y: 0 } : zoomAt(2.6, p.x, p.y, v)));
          lastTap.current = 0;
        } else {
          lastTap.current = now;
        }
      } else if (g && g.view.scale <= 1 && pointers.current.size === 0) {
        const dx = e.clientX - g.startX;
        if (Math.abs(dx) > 70) go(dx < 0 ? 1 : -1);
      }
      gesture.current = null;
    } else {
      const [p] = [...pointers.current.values()];
      gesture.current = { dist: 0, scale: view.scale, mid: centre(p.x, p.y), view, startX: p.x, moved: true };
    }
  };

  const zoomBy = (factor: number) => {
    setAnimate(true);
    setView((v) => zoomAt(v.scale * factor, 0, 0, v));
  };

  if (!img) return null;

  return createPortal(
    <div
      ref={rootRef}
      className={s.root}
      role="dialog"
      aria-modal="true"
      aria-label="Photo viewer"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
        else if (e.key === 'ArrowRight') go(1);
        else if (e.key === 'ArrowLeft') go(-1);
        else if (e.key === '+' || e.key === '=') zoomBy(1.5);
        else if (e.key === '-') zoomBy(1 / 1.5);
        else if (e.key === '0') {
          setAnimate(true);
          setView({ scale: 1, x: 0, y: 0 });
        }
      }}
    >
      <div className={s.bar}>
        <span className={s.counter}>{images.length > 1 ? `${index + 1} / ${images.length}` : ''}</span>
        <button className={s.tool} onClick={() => zoomBy(1 / 1.6)} aria-label="Zoom out">
          <ZoomOut />
        </button>
        <button className={s.tool} onClick={() => zoomBy(1.6)} aria-label="Zoom in">
          <ZoomIn />
        </button>
        <button className={s.tool} onClick={onClose} aria-label="Close">
          <X />
        </button>
      </div>
      <div
        ref={stageRef}
        className={[s.stage, view.scale > 1 && s.zoomed, dragging && s.dragging].filter(Boolean).join(' ')}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <img
          key={img.src}
          src={img.src}
          alt={img.alt ?? ''}
          className={[s.img, animate && s.animate].filter(Boolean).join(' ')}
          style={{ transform: `translate3d(${view.x}px, ${view.y}px, 0) scale(${view.scale})` }}
          draggable={false}
        />
        {images.length > 1 && (
          <>
            <button className={`${s.tool} ${s.nav} ${s.prev}`} onClick={() => go(-1)} onPointerDown={(e) => e.stopPropagation()} aria-label="Previous photo">
              <ChevronLeft />
            </button>
            <button className={`${s.tool} ${s.nav} ${s.next}`} onClick={() => go(1)} onPointerDown={(e) => e.stopPropagation()} aria-label="Next photo">
              <ChevronRight />
            </button>
          </>
        )}
      </div>
      <div className={s.caption}>
        {img.caption}
        <div className={s.hint}>Pinch, scroll or double-tap to zoom · drag to pan{images.length > 1 ? ' · swipe for next' : ''}</div>
      </div>
    </div>,
    document.body,
  );
}
