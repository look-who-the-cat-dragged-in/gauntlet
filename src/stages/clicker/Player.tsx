import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent } from 'react';
import { fmtInt } from '../../lib/format';
import { Button, CenteredSpinner, useToast } from '../../ui';
import type { ActResult, PlayerStageProps } from '../types';
import type { ClickerView } from './index';
import { clickRect } from './layout';
import s from './clicker.module.css';

interface Start extends ActResult {
  session?: string;
  seed?: number;
  count?: number;
}
interface Batch extends ActResult {
  count?: number;
}

type Click = [number, number, number, number];

const FLUSH_MS = 700;
const MAX_BATCH = 60;

export default function ClickerPlayer({ stage, view, act, complete }: PlayerStageProps<ClickerView>) {
  const toast = useToast();
  const arena = useRef<HTMLDivElement>(null);
  const [dims, setDims] = useState<{ w: number; h: number } | null>(null);
  const [session, setSession] = useState<{ id: string; seed: number } | null>(null);
  const [confirmed, setConfirmed] = useState(0);
  const [moved, setMoved] = useState(false);
  const [ripples, setRipples] = useState<{ id: number; x: number; y: number; size: number }[]>([]);
  const queue = useRef<Click[]>([]);
  const inflight = useRef(false);
  const solvedRef = useRef(false);
  const rippleId = useRef(0);
  const [pending, setPending] = useState(0);

  const count = confirmed + pending;
  const target = view.target;

  const start = useCallback(async () => {
    setMoved(false);
    queue.current = [];
    setPending(0);
    const r = await act<Start>('start');
    if (r.ok && r.session && r.seed) {
      setSession({ id: r.session, seed: r.seed });
      setConfirmed(r.count ?? 0);
    }
  }, [act]);

  useEffect(() => {
    void start();
  }, [start]);

  useLayoutEffect(() => {
    const el = arena.current;
    if (!el) return;
    const measure = () => setDims({ w: Math.floor(el.clientWidth), h: Math.floor(el.clientHeight) });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const flush = useCallback(async () => {
    if (inflight.current || !session || !queue.current.length || solvedRef.current) return;
    inflight.current = true;
    const batch = queue.current.slice(0, MAX_BATCH);
    const startAt = confirmed;
    try {
      const r = await act<Batch>('batch', { session: session.id, start: startAt, clicks: batch });
      if (r.ok) {
        queue.current = queue.current.slice(batch.length);
        setPending(queue.current.length);
        setConfirmed(r.count ?? startAt + batch.length);
        if (r.solved) {
          solvedRef.current = true;
          window.setTimeout(complete, 500);
        }
      } else if (r.error === 'session_moved') {
        setMoved(true);
      } else {
        // The server disagreed (too fast, a missed click, or out of sync): adopt its count.
        queue.current = [];
        setPending(0);
        setConfirmed(r.count ?? startAt);
        if (r.error === 'too_fast') toast({ title: 'Whoa there', body: 'Those clicks came in faster than humanly possible and didn’t count.', tone: 'error' });
      }
    } catch {
      /* network blip: keep the queue and retry on the next tick */
    } finally {
      inflight.current = false;
    }
  }, [act, complete, confirmed, session, toast]);

  useEffect(() => {
    const id = window.setInterval(() => void flush(), FLUSH_MS);
    return () => window.clearInterval(id);
  }, [flush]);

  const rect = session && dims ? clickRect(session.seed, count, dims.w, dims.h, view.size) : null;

  const onClick = (e: MouseEvent<HTMLButtonElement>) => {
    // Synthetic clicks (element.click(), dispatched events) and keyboard
    // activation (holding Enter on a focused button) don't count: aim required.
    if (!e.nativeEvent.isTrusted || e.detail === 0 || !rect || !dims || !arena.current || solvedRef.current || count >= target) return;
    const box = arena.current.getBoundingClientRect();
    const x = e.clientX - box.left;
    const y = e.clientY - box.top;
    queue.current.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100, dims.w, dims.h]);
    setPending(queue.current.length);
    const id = ++rippleId.current;
    setRipples((r) => [...r.slice(-6), { id, x: rect.x, y: rect.y, size: rect.size }]);
    window.setTimeout(() => setRipples((r) => r.filter((p) => p.id !== id)), 450);
    if (count + 1 >= target || queue.current.length >= MAX_BATCH) void flush();
  };

  const pct = Math.min(100, (count / target) * 100);

  return (
    <div className={s.root}>
      <div className={s.bar}>
        <div className={s.titleBlock}>
          <div className={s.eyebrow}>{stage.number != null ? `Stage ${String(stage.number).padStart(2, '0')}` : 'Stage'}</div>
          <div className={s.title}>{stage.title}</div>
          {view.body && <div className={s.body}>{view.body}</div>}
        </div>
        <div className={s.counter}>
          <div className={s.count} aria-live="off">
            {fmtInt(count)} <small>/ {fmtInt(target)}</small>
          </div>
          <div className={s.progress}>
            <div className={s.fill} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>
      <div ref={arena} className={s.arena}>
        {!rect && !moved && <CenteredSpinner />}
        {ripples.map((r) => (
          <span key={r.id} className={s.ghost} style={{ left: r.x, top: r.y, width: r.size, height: r.size }} />
        ))}
        {rect && !moved && count < target && (
          <button
            className={s.btn}
            style={{ left: rect.x, top: rect.y, width: rect.size, height: rect.size, fontSize: Math.max(11, Math.min(18, rect.size / 4.2)) }}
            onClick={onClick}
            onMouseDown={(e) => e.preventDefault()}
            tabIndex={-1}
            aria-label={`${view.label} (${fmtInt(count)} of ${fmtInt(target)})`}
          >
            {rect.size >= 44 ? view.label : ''}
          </button>
        )}
        {moved && (
          <div className={s.cover}>
            <div className={s.coverInner}>
              <div className={s.coverTitle}>Open in another tab</div>
              <p className={s.coverBody}>This stage was started somewhere else. Only one place can count clicks at a time.</p>
              <Button variant="primary" onClick={() => void start()}>
                Use this tab
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
