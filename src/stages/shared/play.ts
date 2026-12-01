import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActResult } from '../types';

/**
 * Small helpers shared by the v3 puzzle types' Player components.
 */

/**
 * Tracks a server-imposed cooldown (`rate_limited` + `retryAfter`). Returns
 * the seconds left (re-rendering each second) and a function to feed it any
 * act() result.
 */
export function useCooldown() {
  const [until, setUntil] = useState(0);
  const [, tick] = useState(0);
  useEffect(() => {
    if (until <= Date.now()) return;
    const t = window.setInterval(() => {
      tick((n) => n + 1);
      if (Date.now() >= until) window.clearInterval(t);
    }, 250);
    return () => window.clearInterval(t);
  }, [until]);
  const left = Math.max(0, Math.ceil((until - Date.now()) / 1000));
  const feed = useCallback((r: ActResult | null | undefined) => {
    if (r && r.error === 'rate_limited') setUntil(Date.now() + (Number(r.retryAfter) || 20) * 1000);
    return r;
  }, []);
  return { left, waiting: left > 0, feed };
}

/** requestAnimationFrame loop that hands the callback elapsed ms since start. Stops when `running` is false. */
export function useRaf(running: boolean, cb: (elapsedMs: number, dtMs: number) => void) {
  const ref = useRef(cb);
  ref.current = cb;
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    const start = performance.now();
    let last = start;
    const loop = (now: number) => {
      ref.current(now - start, now - last);
      last = now;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** A short id for list items created in editors. */
export const newId = (prefix = 'i') => `${prefix}${Math.random().toString(36).slice(2, 8)}`;

/** Fisher–Yates with Math.random — for presentation only, never for anything the server checks. */
export function shuffled<T>(list: readonly T[]): T[] {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
